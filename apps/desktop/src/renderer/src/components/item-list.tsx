import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

export const ItemList = ({ children }: { children: ReactNode }) => (
  <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-panel">{children}</ul>
);

interface ItemRowProps {
  actions: ReactNode;
  detail: string;
  title: string;
  /** The page that the whole row leads to, if any. */
  to?: string | undefined;
}

export const ItemRow = ({ actions, detail, title, to }: ItemRowProps) => {
  const name = <bdi className="block truncate text-left text-sm font-medium">{title}</bdi>;

  return (
    <li className="relative flex items-center gap-3 py-2.5 ps-4 pe-2.5 transition-colors has-[a]:hover:bg-accent/60">
      <div className="min-w-0 flex-1">
        {to ? (
          <Link
            className="outline-none after:absolute after:inset-0 focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
            to={to}
          >
            {name}
          </Link>
        ) : (
          name
        )}
        <bdi className="mt-0.5 block truncate text-left text-xs text-muted-foreground">
          {detail}
        </bdi>
      </div>
      {/* Above the link that covers the row. */}
      <div className="relative">{actions}</div>
    </li>
  );
};
