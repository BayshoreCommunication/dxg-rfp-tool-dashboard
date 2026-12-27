/** @jest-environment node */

jest.mock("@/lib/server/backendClient", () => ({ authenticatedBackendFetch: jest.fn() }));

import { authenticatedBackendFetch } from "@/lib/server/backendClient";
import { usageReportFixture } from "@/lib/usage/fixtures";
import { getUsageAction } from "./usage";

const mockedFetch = jest.mocked(authenticatedBackendFetch);
const json = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, headers: new Headers(), json: async () => body }) as unknown as Response;

describe("usage action", () => {
  beforeEach(() => mockedFetch.mockReset());

  test("asks for one of the page's month choices only, and reads the report", async () => {
    mockedFetch.mockResolvedValue(json(200, { success: true, data: usageReportFixture() }));
    await expect(getUsageAction("12")).resolves.toMatchObject({ ok: true, data: { total: { credits: 80 } } });
    expect(String(mockedFetch.mock.calls[0][0])).toMatch(/\/api\/organization\/usage\?months=12$/);
    await getUsageAction("6&organizationId=x");
    expect(String(mockedFetch.mock.calls[1][0])).toMatch(/\/api\/organization\/usage\?months=6$/);
  });

  test("a refusal is a 403 with fixed wording; other failures say so", async () => {
    mockedFetch.mockResolvedValue(json(403, { success: false, message: "internal" }));
    await expect(getUsageAction()).resolves.toEqual({ ok: false, status: 403, error: "Only the Owner and Admins can see the organization's usage." });
    mockedFetch.mockResolvedValue(json(500, { success: false, message: "pg: secret" }));
    const failed = await getUsageAction();
    expect(failed).toMatchObject({ ok: false, error: expect.stringMatching(/couldn't be loaded/) });
    expect(JSON.stringify(failed)).not.toMatch(/secret/);
  });
});
