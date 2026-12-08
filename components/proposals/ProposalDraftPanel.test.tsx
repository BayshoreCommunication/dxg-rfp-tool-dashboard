import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ProposalDraftPanel from "./ProposalDraftPanel";
import { getCandidateReviewAction } from "@/app/actions/candidateApplication";
import {
  createProposalDraftAction,
  decideDraftSectionAction,
  getLatestProposalDraftAction,
  regenerateDraftSectionAction,
  type ProposalDraft,
} from "@/app/actions/proposalDraft";

jest.mock("@/app/actions/proposalDraft", () => ({
  createProposalDraftAction: jest.fn(),
  getProposalDraftAction: jest.fn(),
  getLatestProposalDraftAction: jest.fn(),
  decideDraftSectionAction: jest.fn(),
  regenerateDraftSectionAction: jest.fn(),
}));

jest.mock("@/app/actions/proposalContext", () => ({
  getLatestProposalContextAction: jest
    .fn()
    .mockResolvedValue({ success: true, data: { run: { id: "ctx-run-1" } } }),
}));

jest.mock("@/app/actions/candidateApplication", () => ({
  getCandidateReviewAction: jest
    .fn()
    .mockResolvedValue({ success: true, data: { proposalVersion: 7 } }),
}));

jest.mock("@/app/actions/durableJobs", () => ({
  getDurableJob: jest.fn().mockResolvedValue({
    success: true,
    data: { status: "running" },
    correlationId: "test-correlation",
  }),
}));

const proposalId = "507f1f77bcf86cd799439011";
const mockedLatestDraft = getLatestProposalDraftAction as jest.MockedFunction<
  typeof getLatestProposalDraftAction
>;
const mockedDecide = decideDraftSectionAction as jest.MockedFunction<
  typeof decideDraftSectionAction
>;
const mockedRegenerate = regenerateDraftSectionAction as jest.MockedFunction<
  typeof regenerateDraftSectionAction
>;

const section = (
  key: string,
  heading: string,
  ordinal: number,
  decision: "accepted" | "rejected" | null = null,
  decisionReason: string | null = null,
) => ({
  id: `sec-${key}`,
  key,
  heading,
  ordinal,
  paragraphs: [{ text: `${heading} paragraph.`, citations: ["/eventName"] }],
  decision,
  decisionReason,
});

const draftFixture: { success: true; data: ProposalDraft } = {
  success: true,
  data: {
    run: {
      id: "run-1",
      status: "succeeded",
      provider: "openai",
      model: "gpt-4o-mini",
    },
    sections: [
      section("summary", "Summary", 1, "accepted"),
      section("approach", "Approach", 2, "rejected", "Too vague"),
      section("timeline", "Timeline", 3),
    ],
    gaps: [],
    regenerations: [],
    proposalMutation: false,
    exportEnabled: true,
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockedLatestDraft.mockResolvedValue(draftFixture);
  if (typeof globalThis.crypto?.randomUUID !== "function")
    Object.assign(
      globalThis.crypto ?? (globalThis as { crypto: object }).crypto,
      {
        randomUUID: () => "00000000-0000-4000-8000-000000000000",
      },
    );
});

describe("ProposalDraftPanel section review", () => {
  test("does not show which AI provider or model wrote the draft", async () => {
    render(<ProposalDraftPanel proposalId={proposalId} />);
    expect(await screen.findByText("Accepted ✓")).toBeInTheDocument();
    expect(screen.queryByText("AI processing details")).not.toBeInTheDocument();
    expect(screen.queryByText(/gpt-4o-mini|openai/i)).not.toBeInTheDocument();
  });

  test("renders decision badges from the stored draft", async () => {
    render(<ProposalDraftPanel proposalId={proposalId} />);
    expect(await screen.findByText("Accepted ✓")).toBeInTheDocument();
    expect(screen.getByText("Rejected ✗")).toBeInTheDocument();
    expect(screen.getByText("Summary")).toBeInTheDocument();
    // The undecided section carries controls but no badge.
    expect(screen.getAllByText("Accepted ✓")).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Accept Timeline" }),
    ).toBeInTheDocument();
  });

  test("accepting a section calls the decision action and shows the badge", async () => {
    mockedDecide.mockResolvedValue({
      success: true,
      data: {
        section_key: "timeline",
        decision: "accepted",
        reason: null,
        updated_at: "2026-07-21T10:00:00.000Z",
      },
    });
    render(<ProposalDraftPanel proposalId={proposalId} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Accept Timeline" }),
    );
    await waitFor(() =>
      expect(mockedDecide).toHaveBeenCalledWith(
        proposalId,
        "run-1",
        "timeline",
        {
          decision: "accepted",
        },
      ),
    );
    await waitFor(() =>
      expect(screen.getAllByText("Accepted ✓")).toHaveLength(2),
    );
  });

  test("regenerating a section sends the panel's proposal version and shows a pending state", async () => {
    mockedRegenerate.mockResolvedValue({
      success: true,
      data: {
        runId: "child-run-1",
        jobId: "job-1",
        status: "queued",
        sectionScope: "timeline",
        parentRunId: "run-1",
        created: true,
      },
    });
    render(<ProposalDraftPanel proposalId={proposalId} />);
    const button = await screen.findByRole("button", {
      name: "Regenerate Timeline",
    });
    // The button unlocks once the proposal version has loaded.
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() =>
      expect(mockedRegenerate).toHaveBeenCalledWith(
        proposalId,
        "run-1",
        "timeline",
        7,
        expect.any(String),
      ),
    );
    expect(
      await screen.findByText(/Regenerating this section/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Regenerate Timeline" }),
    ).toBeDisabled();
  });

  test("drafting reads the proposal version again, so applied changes do not block it", async () => {
    const mockedReview = getCandidateReviewAction as jest.MockedFunction<
      typeof getCandidateReviewAction
    >;
    const mockedCreate = createProposalDraftAction as jest.MockedFunction<
      typeof createProposalDraftAction
    >;
    mockedLatestDraft.mockResolvedValue({
      success: false,
      message: "No draft yet",
    } as never);
    mockedCreate.mockResolvedValue({
      success: true,
      data: { jobId: "job-9", runId: "run-9", status: "queued" },
    } as never);
    render(<ProposalDraftPanel proposalId={proposalId} />);
    await waitFor(() => expect(mockedReview).toHaveBeenCalledTimes(1));
    // Applying AI suggestions moves the proposal on to version 8.
    mockedReview.mockResolvedValue({
      success: true,
      data: { proposalVersion: 8 },
    } as never);
    fireEvent.click(screen.getByRole("button", { name: "Create draft" }));
    await waitFor(() =>
      expect(mockedCreate).toHaveBeenCalledWith(proposalId, 8),
    );
  });

  test("renders a reference library chip alongside user-facing field labels", async () => {
    const knowledgeId = "/knowledge/frag-42";
    mockedLatestDraft.mockResolvedValue({
      success: true,
      data: {
        ...draftFixture.data,
        sections: [
          {
            ...section("summary", "Summary", 1),
            paragraphs: [
              {
                text: "Summary paragraph.",
                citations: ["/eventName", knowledgeId],
              },
            ],
          },
        ],
      },
    });
    render(<ProposalDraftPanel proposalId={proposalId} />);
    const chip = await screen.findByText("Reference library");
    expect(chip).not.toHaveAttribute("title");
    // Field-path citations are translated into user-facing labels.
    expect(screen.getByText("Based on: Event Name")).toBeInTheDocument();
  });

  test("the download offers only what was accepted, and says so", async () => {
    mockedLatestDraft.mockResolvedValue(draftFixture);
    render(<ProposalDraftPanel proposalId={proposalId} />);

    const button = await screen.findByRole("button", { name: "Download proposal" });
    // The fixture has one accepted, one rejected and one undecided section, so
    // the planner is told what will actually be in the file before downloading.
    expect(button).toBeEnabled();
    expect(
      screen.getByText(/1 accepted section will be included/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Rejected and undecided sections are left out/),
    ).toBeInTheDocument();
  });

  test("with nothing accepted the download is inert rather than an error to discover", async () => {
    mockedLatestDraft.mockResolvedValue({
      ...draftFixture,
      data: {
        ...draftFixture.data,
        sections: [
          section("summary", "Summary", 1),
          section("approach", "Approach", 2, "rejected"),
        ],
      },
    });
    render(<ProposalDraftPanel proposalId={proposalId} />);

    // Disabled: the backend would answer 409, and making the planner click to
    // find that out is worse than saying it up front.
    const button = await screen.findByRole("button", { name: "Download proposal" });
    expect(button).toBeDisabled();
    expect(
      screen.getByText("Accept at least one section to download the proposal."),
    ).toBeInTheDocument();
  });

  test("where export is off there is no download to click, only a note", async () => {
    // Production had the export flag off while the button still rendered, and
    // a click landed on a raw 503 JSON page.
    mockedLatestDraft.mockResolvedValue({
      ...draftFixture,
      data: { ...draftFixture.data, exportEnabled: false },
    });
    render(<ProposalDraftPanel proposalId={proposalId} />);

    expect(
      await screen.findByText("Downloading from this step isn't available yet. Open the proposal preview and use Download PDF."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Download proposal" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/accepted section will be included/)).not.toBeInTheDocument();
  });

  describe("downloading", () => {
    const originalFetch = global.fetch;
    afterEach(() => {
      global.fetch = originalFetch;
    });

    test("fetches the document through the proxy and saves it", async () => {
      const createObjectURL = jest.fn(() => "blob:draft");
      const revokeObjectURL = jest.fn();
      Object.assign(URL, { createObjectURL, revokeObjectURL });
      const click = jest
        .spyOn(HTMLAnchorElement.prototype, "click")
        .mockImplementation(() => undefined);
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers({
          "content-disposition": 'attachment; filename="northstar-summit-rfp.html"',
        }),
        blob: async () => new Blob(["<html></html>"], { type: "text/html" }),
      }) as unknown as typeof fetch;

      render(<ProposalDraftPanel proposalId={proposalId} />);
      fireEvent.click(await screen.findByRole("button", { name: "Download proposal" }));

      await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
      expect(global.fetch).toHaveBeenCalledWith(
        `/api/proposals/${proposalId}/draft-export`,
        expect.objectContaining({ cache: "no-store" }),
      );
      const anchor = click.mock.contexts[0] as HTMLAnchorElement;
      expect(anchor.download).toBe("northstar-summit-rfp.html");
      expect(anchor.href).toBe("blob:draft");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      click.mockRestore();
    });

    test("a refusal is a sentence in the panel, not a page of JSON", async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 503,
        headers: new Headers({ "content-type": "application/json" }),
        text: async () =>
          JSON.stringify({
            title: "Proposal export is not enabled in this environment.",
            status: 503,
            code: "PROPOSAL_EXPORT_DISABLED",
          }),
      }) as unknown as typeof fetch;

      render(<ProposalDraftPanel proposalId={proposalId} />);
      fireEvent.click(await screen.findByRole("button", { name: "Download proposal" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Downloading isn't available yet.",
      );
      expect(screen.getByRole("button", { name: "Download proposal" })).toBeEnabled();
    });
  });
});
