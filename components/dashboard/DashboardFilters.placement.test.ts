import { placePanel } from "./DashboardFilters";

// Numbers from the local app: the dashboard's Filters button at 1440×900, and on a phone.
describe("placePanel", () => {
  it("opens below the button, as before, when the panel fits there", () => {
    expect(placePanel({ buttonTop: 642, buttonBottom: 682, ceiling: 0, floor: 1430, panelHeight: 450 })).toEqual({
      side: "below",
      maxHeight: 732,
    });
  });

  it("opens above when the support button leaves too little room below (QA audit BUG-17)", () => {
    expect(placePanel({ buttonTop: 642, buttonBottom: 682, ceiling: 0, floor: 831, panelHeight: 450 })).toEqual({
      side: "above",
      maxHeight: 626,
    });
  });

  it("stays under a fixed header and scrolls when neither side fits", () => {
    expect(placePanel({ buttonTop: 386, buttonBottom: 426, ceiling: 64, floor: 683, panelHeight: 450 })).toEqual({
      side: "above",
      maxHeight: 306,
    });
  });

  it("keeps the side with more room, and a usable height, in a very short window", () => {
    expect(placePanel({ buttonTop: 100, buttonBottom: 140, ceiling: 64, floor: 300, panelHeight: 450 })).toEqual({
      side: "below",
      maxHeight: 200,
    });
  });
});
