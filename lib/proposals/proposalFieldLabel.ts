import proposalFormUi from "@/contracts/proposal/v1/proposal-form-ui.v1.json";

type FieldUi = { label?: string };

const configuredLabels = Object.fromEntries(
  Object.entries(proposalFormUi.fields as Record<string, FieldUi>).flatMap(
    ([path, field]) => (field.label ? [[path, field.label]] : []),
  ),
) as Record<string, string>;

// The extraction service still returns a few compatibility paths that differ
// from the form contract. Keep their planner-facing names here so the UI never
// has to expose an implementation path.
const compatibilityLabels: Record<string, string> = {
  "/content/event/attendees": "Total Attendance",
  "/content/event/eventFormat": "Event Format",
  "/content/event/eventName": "Event Name",
  "/content/event/eventType": "Event Type",
  "/content/venueSchedule/city": "Venue City",
  "/content/venueSchedule/loadIn/date": "Load-in Date",
  "/content/venueSchedule/numberOfEventRooms": "Number of Event Rooms",
  "/content/venueSchedule/region": "State / Region",
  "/content/venueSchedule/roomCount": "Number of Event Rooms",
  "/content/venueSchedule/strike/date": "Strike Date",
  "/content/venueSchedule/venueCity": "Venue City",
  "/content/venueSchedule/venueConfirmedStatus": "Venue Status",
  "/content/venueSchedule/venueName": "Venue Name",
  "/content/venueSchedule/venueState": "Venue State",
  "/content/venueSchedule/venueType": "Venue Type",
};

const titleCase = (value: string): string =>
  value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const acronym = word.toLowerCase();
      if (["av", "coi", "id", "qa", "rfp", "url"].includes(acronym)) {
        return acronym.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");

export const proposalFieldLabel = (path: string | undefined): string => {
  if (!path) return "Proposal Detail";
  if (compatibilityLabels[path]) return compatibilityLabels[path];
  if (configuredLabels[path]) return configuredLabels[path];

  const segments = path.split("/").filter(Boolean);
  const leaf = segments.at(-1) === "*" ? segments.at(-2) : segments.at(-1);
  // Money is stored in minor units under an "amountMinor" leaf; the planner
  // knows the field by its parent ("Budget"), not by the storage name.
  if (leaf === "amountMinor" && segments.length > 1)
    return titleCase(segments.at(-2) as string);
  return leaf ? titleCase(leaf) : "Proposal Detail";
};

export const isMinorUnitPath = (path: string | undefined): boolean =>
  Boolean(path && /(?:^|\/)amountMinor$/.test(path));

// 18500000 minor units in USD reads "$185,000.00", never the raw integer.
export const formatMinorUnits = (
  value: unknown,
  currency = "USD",
): string | null => {
  const minor = typeof value === "string" ? Number(value) : value;
  if (typeof minor !== "number" || !Number.isFinite(minor)) return null;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency.toUpperCase(),
    }).format(minor / 100);
  } catch {
    return `${(minor / 100).toFixed(2)} ${currency.toUpperCase()}`;
  }
};
