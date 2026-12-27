import { featureLabel, memberLabel, monthLabel, monthsParam, toUsageReport, usageCsv, usageCsvName } from "./usage";
import { usageReportFixture } from "./fixtures";

describe("usage report", () => {
  test("reads the backend's answer and drops what it can't read", () => {
    const raw = {
      ...usageReportFixture(),
      months: ["2026-12", "bad"],
      byMember: [...usageReportFixture().byMember, { key: "Bad Key!", name: "x" }, { key: "m9", name: "y".repeat(500), credits: -4 }],
      byFeature: [{ feature: "new_feature_x", credits: 3 }, { feature: "<script>", credits: 1 }],
    };
    const report = toUsageReport(raw)!;
    expect(report.months).toEqual(["2026-12"]);
    expect(report.byMember.map((m) => m.key)).toEqual(["m1", "m3", "unattributed", "m2", "m9"]);
    expect(report.byMember[4]).toMatchObject({ name: null, credits: 0 });
    expect(report.byFeature).toEqual([{ feature: "new_feature_x", credits: 3 }]);
    expect(report.total.adjustedCredits).toBe(-15);
    expect(toUsageReport({ months: [] , total: {} })).toBeNull();
    expect(toUsageReport(null)).toBeNull();
  });

  test("words: features, members, months and the months choice", () => {
    expect(featureLabel("conversation_chat")).toBe("Proposal chat");
    expect(featureLabel("new_feature_x")).toBe("Other AI features");
    expect(memberLabel({ key: "unattributed", name: null, email: null })).toBe("Not linked to a member");
    expect(memberLabel({ key: "m1", name: null, email: "a@b.c" })).toBe("a@b.c");
    expect(monthLabel("2026-12")).toBe("Dec 2026");
    expect(monthsParam("12")).toBe(12);
    expect(monthsParam("7")).toBe(6);
    expect(monthsParam(undefined)).toBe(6);
  });

  test("the CSV quotes every text cell and stops a spreadsheet running a typed formula", () => {
    const csv = usageCsv(usageReportFixture());
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const rows = csv.slice(1).trim().split("\r\n");
    expect(rows[0]).toBe('"Month","Member","Email","Use","Count","AI credits"');
    expect(rows[1]).toBe('"2026-11","Ana Planner","ana@example.com","Proposal chat",4,40');
    expect(rows[2]).toBe('"2026-12","\'=HYPERLINK(""x"")","","Proposals created",1,0');
    expect(rows[3]).toBe('"2026-12","RFPilot adjustment","","Credit correction by RFPilot",1,-15');
    expect(usageCsvName(usageReportFixture())).toBe("rfpilot-usage-2026-10-to-2026-12.csv");
  });
});
