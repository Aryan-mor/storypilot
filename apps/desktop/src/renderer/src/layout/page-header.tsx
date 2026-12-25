import type { ReactNode } from "react";

interface PageHeaderProps {
  /** What the user does most on this page. */
  action?: ReactNode;
  summary: string;
  title: string;
}

export const PageHeader = ({ action, summary, title }: PageHeaderProps) => (
  <div className="mb-6 flex items-start justify-between gap-6">
    <div className="min-w-0">
      <h1 className="text-left text-2xl font-semibold tracking-tight wrap-anywhere" dir="auto">
        {title}
      </h1>
      <p className="mt-1 max-w-[65ch] text-pretty text-muted-foreground">{summary}</p>
    </div>
    {action ? <div className="shrink-0">{action}</div> : null}
  </div>
);
