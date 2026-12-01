import { exportErrorMessage, GENERIC_EXPORT_ERROR } from "./exportDownload";

describe("exportErrorMessage", () => {
  test("any export switched off reads the same, whichever document it is", () => {
    for (const code of [
      "PROPOSAL_EXPORT_DISABLED",
      "INVESTMENT_EXPORT_DISABLED",
      "VENDOR_ANALYSIS_EXPORT_DISABLED",
    ])
      expect(
        exportErrorMessage(503, JSON.stringify({ code, title: "x is not enabled in this environment." })),
      ).toBe("Downloading isn't available yet.");
  });

  test("planner-facing backend titles pass through for normal refusals", () => {
    expect(
      exportErrorMessage(
        404,
        JSON.stringify({ code: "INVESTMENT_REPORT_NOT_FOUND", title: "Generate an estimate before exporting it." }),
      ),
    ).toBe("Generate an estimate before exporting it.");
  });

  test("plain-text proxy bodies and server faults never reach the planner verbatim", () => {
    expect(exportErrorMessage(401, "Unauthorized")).toBe(
      "Your session has ended. Sign in again to download.",
    );
    expect(exportErrorMessage(502, "Upstream unavailable")).toMatch(/couldn't be reached/);
    expect(exportErrorMessage(500, JSON.stringify({ title: "Draft operation failed", code: "INTERNAL_ERROR" }))).toBe(
      GENERIC_EXPORT_ERROR,
    );
    expect(exportErrorMessage(400, "Invalid proposal id")).toBe(GENERIC_EXPORT_ERROR);
  });
});
