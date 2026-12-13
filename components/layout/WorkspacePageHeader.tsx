import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

// The top of a Workspace page (Team, Settings): a "Workspace › Page" trail, the title, one line
// on what the page is for, and an optional action on the right. Explicit colours, because
// app/globals.css repaints the slate classes in dark mode over any dark: variant.
export default function WorkspacePageHeader({
  page,
  title,
  description,
  action,
}: {
  page: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <nav aria-label="Breadcrumb">
          <ol className="flex items-center gap-1.5 text-xs font-medium text-[#475569] dark:text-[#b8c6d1]">
            <li>Workspace</li>
            <li aria-hidden className="flex">
              <ChevronRight size={12} />
            </li>
            <li aria-current="page" className="text-[#0f172a] dark:text-white">
              {page}
            </li>
          </ol>
        </nav>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0f172a] dark:text-white">{title}</h1>
        <p className="mt-1 text-sm text-[#475569] dark:text-[#b8c6d1]">{description}</p>
      </div>
      {action}
    </div>
  );
}
