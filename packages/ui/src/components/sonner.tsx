import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

const POPOVER_COLORS = {
  "--normal-bg": "var(--popover)",
  "--normal-border": "var(--border)",
  "--normal-text": "var(--popover-foreground)",
} as CSSProperties;

export const Toaster = (props: ToasterProps) => (
  <Sonner
    className="toaster group [&_div[data-content]]:w-full"
    style={POPOVER_COLORS}
    theme="system"
    {...props}
  />
);
