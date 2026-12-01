import { fireEvent, render, screen } from "@testing-library/react";
import BudgetProposalPreferences from "@/components/proposals/ProposalsProcess.tsx/BudgetProposalPreferences";
import ProposalValidationSummary from "@/components/proposals/ProposalValidationSummary";
import type { BudgetData, ProposalSettings } from "@/components/proposals/AddNewProposal";
import { focusInvalidField } from "./focusInvalidField";

const settings = {
  branding: { linkPrefix: "", defaultFont: "Inter" },
  proposals: { proposalLanguage: "English", defaultCurrency: "USD", priceSeparator: ",", decimalPrecision: "2", dateFormat: "MM-dd-yyyy", expiryDate: "7 days" },
} as unknown as ProposalSettings;

const budget = {
  estimatedAvBudget: "",
  budgetFlexibility: "",
  proposalFormatPreferences: ["PDF"],
  evaluationMatrix: { technicalApproach: 25, crewExperience: 20, hybridVirtual: 20, pricing: 15, creativeScenic: 10, responsiveness: 7, sustainabilityDei: 3 },
  evaluationMatrixConfirmed: true,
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
} as unknown as BudgetData;

const renderBudgetStep = () => {
  const view = render(
    <div data-testid="editor">
      <ProposalValidationSummary section="Investment & Evaluation" issues={["Estimated AV budget range"]} onIssueClick={jest.fn()} />
      <BudgetProposalPreferences data={budget} onChange={jest.fn()} onContinue={jest.fn()} onBack={jest.fn()} proposalSettings={settings} showErrors />
    </div>,
  );
  return view.getByTestId("editor");
};

let scrollIntoView: jest.Mock;
const setReducedMotion = (reduce: boolean) => {
  window.matchMedia = jest.fn().mockReturnValue({ matches: reduce, addEventListener: jest.fn(), removeEventListener: jest.fn() });
};

beforeEach(() => {
  scrollIntoView = jest.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
  setReducedMotion(false);
});

test("a failed Continue focuses the first missing field and scrolls it into view smoothly", () => {
  const editor = renderBudgetStep();
  // The step marks the missing budget tier inline once errors are shown.
  expect(screen.getByText("Budget tier is required.")).toBeInTheDocument();
  const focused = focusInvalidField(editor);
  // The first tier card of "Estimated AV Budget Range", not the summary or the field-help icon.
  expect(focused).toBe(document.activeElement);
  expect(focused?.closest('[role="group"]')).toHaveAttribute("aria-labelledby", "budget-estimated-av-budget-range-label");
  expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
});

test("honours reduced motion with an instant scroll", () => {
  setReducedMotion(true);
  const editor = renderBudgetStep();
  focusInvalidField(editor);
  expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
});

test("keeps the field clear of the fixed header with a scroll margin", () => {
  const main = document.createElement("main");
  main.style.paddingTop = "64px";
  document.body.appendChild(main);
  try {
    const editor = renderBudgetStep();
    const focused = focusInvalidField(editor);
    const container = focused?.closest<HTMLElement>("[data-assistant-field-key]") ?? focused?.parentElement;
    expect(container?.style.scrollMarginTop).toBe("80px");
  } finally {
    main.remove();
  }
});

test("a summary item moves to the field it names", () => {
  const editor = renderBudgetStep();
  const focused = focusInvalidField(editor, "Proposal submission due date");
  expect(focused).toHaveAttribute("id", "proposalSubmissionDueDate");
  expect(document.activeElement).toBe(focused);
});

test("falls back to the first marked field when no label matches the item", () => {
  const editor = renderBudgetStep();
  const focused = focusInvalidField(editor, "Something not on this step");
  expect(focused?.closest('[role="group"]')).toHaveAttribute("aria-labelledby", "budget-estimated-av-budget-range-label");
});

test("summary items are buttons that report the item clicked", () => {
  const onIssueClick = jest.fn();
  render(<ProposalValidationSummary section="Investment & Evaluation" issues={["Estimated AV budget range"]} onIssueClick={onIssueClick} />);
  fireEvent.click(screen.getByRole("button", { name: "Estimated AV budget range" }));
  expect(onIssueClick).toHaveBeenCalledWith("Estimated AV budget range");
});

test("returns null when nothing is marked", () => {
  const root = document.createElement("div");
  root.innerHTML = '<label for="x">Name</label><input id="x" />';
  document.body.appendChild(root);
  expect(focusInvalidField(root)).toBeNull();
  root.remove();
});
