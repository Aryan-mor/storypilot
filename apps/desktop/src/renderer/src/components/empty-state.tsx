import type { ReactNode } from "react";

interface EmptyStateProps {
  /** What solves it. */
  action: ReactNode;
  children: ReactNode;
}

export const EmptyState = ({ action, children }: EmptyStateProps) => (
  <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center">
    <p className="text-sm text-pretty text-muted-foreground">{children}</p>
    {action}
  </div>
);
