import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode, Ref } from "react";
import { cn } from "@packages/ui/lib/utils";

const SHAPES = {
  cover: "aspect-square",
  face: "aspect-[4/5]",
  tall: "aspect-[9/16]",
} as const;

const GRIDS = {
  large: "grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]",
  small: "grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]",
} as const;

const HIDDEN = { opacity: 0, scale: 0.96 };
const SHOWN = { opacity: 1, scale: 1 };

interface GalleryProps {
  children: ReactNode;
  size?: keyof typeof GRIDS;
}

/** A grid of cards that move to their new places when the list changes. */
export const Gallery = ({ children, size = "small" }: GalleryProps) => (
  <ul className={cn("relative grid gap-4", GRIDS[size])}>
    <AnimatePresence initial={false} mode="popLayout">
      {children}
    </AnimatePresence>
  </ul>
);

interface GalleryCardProps {
  /** The "⋯" menu, above the picture. */
  actions?: ReactNode;
  /** Over the picture, such as what still waits for the user. */
  badge?: ReactNode;
  detail?: ReactNode;
  picture: ReactNode;
  ref?: Ref<HTMLLIElement>;
  shape: keyof typeof SHAPES;
  title: string;
  /** The page that the card leads to. */
  to: string;
}

export const GalleryCard = ({
  actions,
  badge,
  detail,
  picture,
  ref,
  shape,
  title,
  to,
}: GalleryCardProps) => (
  <motion.li
    animate={SHOWN}
    className="group relative min-w-0"
    exit={HIDDEN}
    initial={HIDDEN}
    layout
    ref={ref}
    transition={{ duration: 0.18 }}
  >
    <Link
      className="flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-panel transition-[translate,border-color] duration-200 outline-none hover:-translate-y-0.5 hover:border-ring/60 focus-visible:ring-[3px] focus-visible:ring-ring/50"
      to={to}
    >
      <div
        className={cn(
          "relative flex items-center justify-center overflow-hidden bg-muted text-muted-foreground",
          SHAPES[shape],
        )}
      >
        {picture}
        {badge ? (
          <div className="pointer-events-none absolute start-2 bottom-2">{badge}</div>
        ) : null}
      </div>
      <div className="min-w-0 px-3 py-2.5">
        <bdi className="block truncate text-left text-sm font-medium" title={title}>
          {title}
        </bdi>
        {detail ? (
          <div className="mt-0.5 truncate text-xs text-muted-foreground">{detail}</div>
        ) : null}
      </div>
    </Link>
    {actions ? (
      <div className="absolute end-2 top-2 rounded-md bg-card/90 shadow-panel">{actions}</div>
    ) : null}
  </motion.li>
);
