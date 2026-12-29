import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

interface BackLinkProps {
  children: ReactNode;
  to: string;
}

/** Leads to the page above this one. */
export const BackLink = ({ children, to }: BackLinkProps) => (
  <Link
    className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
    to={to}
  >
    <ChevronLeft aria-hidden className="size-4" />
    {children}
  </Link>
);
