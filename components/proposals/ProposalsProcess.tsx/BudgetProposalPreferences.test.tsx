import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import BudgetProposalPreferences from "./BudgetProposalPreferences";
import type { BudgetData, ProposalSettings } from "../AddNewProposal";

const settings = {
  branding: { linkPrefix: "", defaultFont: "Inter" },
  proposals: {
    proposalLanguage: "English",
    defaultCurrency: "USD",
    priceSeparator: ",",
    decimalPrecision: "2",
    dateFormat: "MM-dd-yyyy",
    expiryDate: "7 days",
  },
} as unknown as ProposalSettings;

const budget = (overrides: Partial<BudgetData> = {}): BudgetData => ({
  estimatedAvBudget: "",
  budgetFlexibility: "",
  proposalFormatPreferences: [],
  evaluationMatrix: {
    technicalApproach: 25,
    crewExperience: 20,
    hybridVirtual: 20,
    pricing: 15,
    creativeScenic: 10,
    responsiveness: 7,
    sustainabilityDei: 3,
  },
  evaluationMatrixConfirmed: false,
  sustainabilityDeiNotes: "",
  vendorQuestionsDueDate: "",
  responseToVendorQuestionsDate: "",
  proposalSubmissionDueDate: "",
  shortlistNotificationDate: "",
  vendorPresentationOpportunity: "",
  vendorPresentationDate: "",
  vendorSelectionDate: "",
  decisionDate: "",
  competitiveBid: "",
  numberOfProposals: "",
  scoringNotes: "",
  callWithDxgProducer: "",
  howDidYouHear: "",
  howDidYouHearOther: "",
  ...overrides,
} as BudgetData);

const renderStep = (
  data: BudgetData,
  onChange = jest.fn(),
  event: { eventFormat?: string; hasScenicOnAnyRoom?: boolean; contentServicesNeeded?: string } = {},
) => {
  render(
    <BudgetProposalPreferences
      data={data}
      onChange={onChange}
      onContinue={jest.fn()}
      onBack={jest.fn()}
      proposalSettings={settings}
      {...event}
    />,
  );
  return onChange;
};

describe("evaluation weightings", () => {
  test("the shipped defaults are presented as a suggestion, not the planner's choice", () => {
    // Vendors are scored on these numbers, so pre-populated weights must not
    // read as decisions the planner made.
    renderStep(budget());
    expect(screen.getByText(/suggested weightings/i)).toBeInTheDocument();
    expect(screen.queryByText(/Weightings confirmed/i)).not.toBeInTheDocument();
  });

  test("confirming the suggestion records the planner's acceptance", async () => {
    const user = userEvent.setup();
    const onChange = renderStep(budget());
    await user.click(screen.getByRole("button", { name: /Use these weightings/i }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ evaluationMatrixConfirmed: true }),
    );
  });

  test("rows hidden for the event carry no weight into what is saved", async () => {
    // Only the visible rows have to total 100, so a hidden row's shipped
    // default would otherwise be scored as weight the planner never saw.
    const user = userEvent.setup();
    const onChange = renderStep(budget(), jest.fn(), { eventFormat: "In-Person" });
    await user.click(screen.getByRole("button", { name: /Use these weightings/i }));
    expect(onChange).toHaveBeenCalledWith({
      evaluationMatrix: expect.objectContaining({ hybridVirtual: 0, creativeScenic: 0, technicalApproach: 25 }),
      evaluationMatrixConfirmed: true,
    });

    onChange.mockClear();
    await user.type(screen.getAllByRole("spinbutton")[0], "5");
    expect(onChange).toHaveBeenLastCalledWith({
      evaluationMatrix: expect.objectContaining({ hybridVirtual: 0, creativeScenic: 0 }),
      evaluationMatrixConfirmed: true,
    });
  });

  test("rows the event uses keep their weight", async () => {
    const user = userEvent.setup();
    const onChange = renderStep(budget(), jest.fn(), { eventFormat: "Hybrid", hasScenicOnAnyRoom: true });
    await user.click(screen.getByRole("button", { name: /Use these weightings/i }));
    expect(onChange).toHaveBeenCalledWith({
      evaluationMatrix: expect.objectContaining({ hybridVirtual: 20, creativeScenic: 10 }),
      evaluationMatrixConfirmed: true,
    });
  });

  test("adjusting a weight counts as accepting the weightings", async () => {
    const user = userEvent.setup();
    const onChange = renderStep(budget());
    const weights = screen.getAllByRole("spinbutton");
    await user.type(weights[0], "5");
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ evaluationMatrixConfirmed: true }),
    );
  });

  test("an accepted matrix stops asking and says it will be published", () => {
    renderStep(budget({ evaluationMatrixConfirmed: true }));
    expect(screen.getByText(/Weightings confirmed/i)).toBeInTheDocument();
    expect(screen.queryByText(/suggested weightings/i)).not.toBeInTheDocument();
  });
});

describe("producer consultation guidance", () => {
  test("asks for a producer call in a full sentence and marks it required right after the text", () => {
    renderStep(budget(), jest.fn(), {});
    const fieldLabel = document.getElementById("budget-producer-call-label");
    expect(fieldLabel).toHaveTextContent(
      "Would you like a call with an RFPilot producer? It helps clarify requirements, improve vendor responses, and plan negotiation with venues before you sign an agreement.",
    );
    expect(fieldLabel?.closest("[data-assistant-field-key]")).toHaveAttribute(
      "data-assistant-field-key",
      "/content/budgetPreferences/producerCallRequested",
    );
    // The star is the label's last inline child, not a separate flex item
    // floating at the row's edge, and it is decorative for screen readers.
    expect(fieldLabel).not.toHaveClass("flex");
    expect(fieldLabel).not.toHaveClass("uppercase");
    const star = within(fieldLabel as HTMLElement).getByText("*");
    expect(star).toHaveAttribute("aria-hidden", "true");
    expect(star.previousSibling?.textContent).toMatch(/agreement\.$/);
    expect(screen.getByRole("group", { name: /Would you like a call with an RFPilot producer\?.*\(required\)/ })).toBeInTheDocument();
    expect(screen.queryByText(/Setup a call/)).not.toBeInTheDocument();
  });

  test("required labels keep the star inline with the label text", () => {
    renderStep(budget());
    const label = document.getElementById("budget-estimated-av-budget-range-label") as HTMLElement;
    const star = within(label).getByText("*");
    expect(star.parentElement).toHaveClass("min-w-0");
    expect(star.parentElement).toHaveTextContent(/^Estimated AV Budget Range\* \(required\)$/);
  });
});

describe("proposal submission due date window", () => {
  const isoDaysFromToday = (days: number) => {
    const day = new Date();
    day.setDate(day.getDate() + days);
    return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
  };
  const longDate = (iso: string) => {
    const [year, month, day] = iso.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };
  const renderWithStart = (data: BudgetData, eventStartDate: string) =>
    render(
      <BudgetProposalPreferences
        data={data}
        onChange={jest.fn()}
        onContinue={jest.fn()}
        onBack={jest.fn()}
        proposalSettings={settings}
        eventStartDate={eventStartDate}
      />,
    );

  test("names the event start date as the latest allowed due date", () => {
    const start = isoDaysFromToday(40);
    renderWithStart(budget(), start);
    expect(screen.getByText(`Must be on or before the event start date (${longDate(start)}).`)).toBeInTheDocument();
  });

  test("flags a due date after the event start date, e.g. after the start date moves earlier", () => {
    const start = isoDaysFromToday(20);
    renderWithStart(budget({ proposalSubmissionDueDate: isoDaysFromToday(25) }), start);
    expect(
      screen.getByText(`Proposal submission must be on or before the event start date (${longDate(start)}).`),
    ).toBeInTheDocument();
  });

  test("flags a due date in the past", () => {
    renderWithStart(budget({ proposalSubmissionDueDate: isoDaysFromToday(-2) }), isoDaysFromToday(30));
    expect(screen.getByText("Proposal submission cannot be in the past.")).toBeInTheDocument();
  });

  test("accepts a due date on the event start date", () => {
    const start = isoDaysFromToday(20);
    renderWithStart(budget({ proposalSubmissionDueDate: start }), start);
    expect(screen.queryByText(/Proposal submission must be/)).not.toBeInTheDocument();
    expect(screen.queryByText(/cannot be in the past/)).not.toBeInTheDocument();
  });
});
