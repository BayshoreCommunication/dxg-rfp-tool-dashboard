// The public vendor response page's read (GET /api/vendor-responses/workspace), for one proposal
// whose structured response is switched off. Synthetic data only.

const PROPOSAL_ID = "6a7aa6f2c7e1575700216e0a";

/** @type {import("../../contracts/generated/vendor-response-workspace-v1").VendorResponseWorkspaceV1} */
const structuredOff = {
  schemaVersion: "vendor-response-workspace.v1",
  proposalTitle: "Annual Leadership Summit",
  capabilities: { structuredResponse: false, responseFormat: "legacy_unstructured", reason: "proposal_not_enabled" },
  access: { state: "open", canEdit: true, canSubmit: true },
  questionnaire: null,
  draft: null,
  currentSubmission: null,
};

export function handleVendorWorkspace(request, response, url) {
  if (request.method !== "GET" || url.pathname !== "/api/vendor-responses/workspace") return false;
  if (url.searchParams.get("proposalId") !== PROPOSAL_ID) return false;
  response.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify({ success: true, data: structuredOff }));
  return true;
}
