import { AlertCircle } from "lucide-react";

export type ProposalValidationSummaryProps = {
  section: string;
  issues: string[];
  /** When set, each item is a link-style button that moves to its field. */
  onIssueClick?: (issue: string) => void;
};

export default function ProposalValidationSummary({
  section,
  issues,
  onIssueClick,
}: ProposalValidationSummaryProps) {
  if (issues.length === 0) return null;

  return (
    <section
      aria-labelledby="proposal-validation-summary-title"
      className="m-4 rounded-2xl border border-warning/40 bg-warning-soft p-4 text-amber-950 sm:m-6"
      role="alert"
      data-validation-summary
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 shrink-0 text-warning-strong" size={20} aria-hidden="true" />
        <div className="min-w-0">
          <h2 id="proposal-validation-summary-title" className="text-sm font-extrabold">
            {section} needs {issues.length} {issues.length === 1 ? "item" : "items"}
          </h2>
          <p className="mt-1 text-xs leading-5 text-warning-strong">
            Complete the highlighted fields below. This list updates as you fix them.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {issues.map((issue) => (
              <li key={issue}>
                {onIssueClick ? (
                  <button
                    type="button"
                    onClick={() => onIssueClick(issue)}
                    className="text-left font-semibold underline decoration-1 underline-offset-2 hover:text-warning-strong focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    {issue}
                  </button>
                ) : (
                  issue
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
