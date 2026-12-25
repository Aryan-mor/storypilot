import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

interface BackLinkProps {
  children: ReactNode;
  to: string;
}

/** Leads to the page above this one. */
export const BackLink = ({ children, to }: BackLinkProps) => (
  <Link
    className="mb-4 inline-block text-sm text-muted-foreground underline-offset-4 hover:underline"
    to={to}
  >
    {children}
  </Link>
);
