/** @jest-environment node */

import { authenticatedBackendFetch } from "@/lib/server/backendClient";
import {
  copyProposalAction,
  createProposalAction,
  createProposalViewAccessGrantAction,
  getProposalByIdAction,
  updateProposalAction,
} from "./proposals";

jest.mock("@/lib/server/backendClient", () => ({
  authenticatedBackendFetch: jest.fn(),
}));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));

const mockedFetch = jest.mocked(authenticatedBackendFetch);

describe("proposal write actions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch.mockImplementation(async () =>
      Response.json({ message: "Saved", data: { _id: "proposal-1" } }),
    );
  });

  test("never sends retired standalone recording data from create or update", async () => {
    const stalePayload = {
      event: { eventName: "Annual Summit" },
      roomByRoom: [
        { videoRecording: { videoRecording: "Yes", recordingCodec: "H.264" } },
      ],
      videoRecordingStep: {
        videoRecordingRequired: "YES",
        deliveryMethod: ["RETIRED_SECRET"],
      },
      "videoRecordingStep.numberOfCameras": "99",
    };

    await createProposalAction(stalePayload as never);
    await updateProposalAction("proposal-1", stalePayload as never);

    for (const [, request] of mockedFetch.mock.calls) {
      const body = JSON.parse(String(request?.body)) as Record<string, unknown>;
      expect(body).not.toHaveProperty("videoRecordingStep");
      expect(body).not.toHaveProperty("videoRecordingStep.numberOfCameras");
      expect(body.roomByRoom).toEqual(stalePayload.roomByRoom);
      expect(JSON.stringify(body)).not.toContain("RETIRED_SECRET");
    }
  });

  test("requests a 30-day read-only grant for copied proposal links", async () => {
    mockedFetch.mockResolvedValueOnce(
      Response.json(
        {
          success: true,
          grant: {
            token: "opaque-grant",
            expiresAt: "2026-10-03T00:00:00.000Z",
          },
        },
        { status: 201 },
      ),
    );

    const result = await createProposalViewAccessGrantAction("proposal-1");

    expect(result).toEqual({
      success: true,
      token: "opaque-grant",
      expiresAt: "2026-10-03T00:00:00.000Z",
    });
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/public-access"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          resourceId: "proposal-1",
          purpose: "proposal:view",
          expiresInHours: 720,
        }),
      }),
    );
  });

  test("derives only the dashboard's own proposal link, whatever link prefix is stored", async () => {
    mockedFetch.mockResolvedValue(
      Response.json({
        data: {
          _id: "proposal-1",
          event: { eventName: "Annual Summit" },
          proposalSettings: { linkPrefix: "acme" },
        },
      }),
    );

    const result = await getProposalByIdAction("proposal-1");
    const data = result.data as Record<string, unknown>;

    expect(data.proposalSlug).toBe("annual-summit-proposal-1");
    expect(String(data.proposalLink)).toMatch(/\/proposal\/annual-summit-proposal-1$/);
    expect(data).not.toHaveProperty("publicProposalLink");
    expect(JSON.stringify(data)).not.toMatch(/goprospero|acme\./i);
  });
});

describe("plan refusals (subscriptions phase 4c)", () => {
  test("a monthly proposal limit on create and copy reads as the plan, never the backend's old text", async () => {
    const refusal = { success: false, code: "PLAN_LIMIT_REACHED", status: 403, message: "Contact us to upgrade.", limitKey: "proposals", allowed: 10, used: 10, period: "2026-12" };
    mockedFetch.mockImplementation(async () => Response.json(refusal, { status: 403 }));
    const created = await createProposalAction({ event: { eventName: "Summit" } } as never);
    const copied = await copyProposalAction("64b7f0c2a1b2c3d4e5f60718");
    for (const result of [created, copied]) {
      expect(result).toMatchObject({ success: false, status: 403, code: "PLAN_LIMIT_REACHED" });
      expect(result.message).toBe("Proposal limit reached. Your plan includes 10 proposals this month and your organization has used them all. Your allowance resets on 1 January 2027. The Owner can upgrade on Plan & billing.");
    }
  });
});
