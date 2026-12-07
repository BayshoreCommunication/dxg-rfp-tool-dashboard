import {
  formatMinorUnits,
  isMinorUnitPath,
  proposalFieldLabel,
} from "./proposalFieldLabel";

describe("minor-unit money", () => {
  test("labels an amountMinor leaf by its parent and formats the amount", () => {
    expect(proposalFieldLabel("budget/amountMinor")).toBe("Budget");
    expect(isMinorUnitPath("budget/amountMinor")).toBe(true);
    expect(isMinorUnitPath("/content/budget/currency")).toBe(false);
    expect(formatMinorUnits(18500000)).toBe("$185,000.00");
    expect(formatMinorUnits("18500000", "eur")).toBe("€185,000.00");
    expect(formatMinorUnits("not money")).toBeNull();
  });
});
