import type { ReactNode } from "react";

/** The approval of a step, kept at the bottom of the window while the user reads through it. */
export const StickyActions = ({ children }: { children: ReactNode }) => (
  <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-end gap-3 rounded-xl border bg-card p-3 shadow-panel">
    {children}
  </div>
);
