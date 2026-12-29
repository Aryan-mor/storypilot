import type { ReactNode } from "react";

interface ToolbarProps {
  /** Search and filters. */
  children: ReactNode;
  /** How many items are shown, said at the end of the row. */
  count: string;
}

export const Toolbar = ({ children, count }: ToolbarProps) => (
  <div className="flex flex-wrap items-center gap-3">
    {children}
    <p className="ms-auto text-sm text-muted-foreground tabular-nums" role="status">
      {count}
    </p>
  </div>
);
