import type { ReactNode } from "react";

interface PageHeaderProps {
  /** What the user does most on this page. */
  action?: ReactNode;
  summary: string;
  title: string;
}

export const PageHeader = ({ action, summary, title }: PageHeaderProps) => (
  <div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
    <div className="min-w-0 flex-1 basis-80">
      <h1 className="text-left text-2xl font-semibold tracking-tight wrap-anywhere" dir="auto">
        {title}
      </h1>
      <p className="mt-1 max-w-[65ch] text-pretty text-muted-foreground">{summary}</p>
    </div>
    {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
  </div>
);
