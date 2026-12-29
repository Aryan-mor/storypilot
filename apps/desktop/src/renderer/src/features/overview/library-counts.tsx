import { Link } from "@tanstack/react-router";
import type { Section } from "@/sections";

const pathOf = (slug: string): string => `/${slug}`;

interface LibraryCountsProps {
  counts: readonly { count: number; section: Section }[];
}

/** How much there is of each thing, with a way to it. */
export const LibraryCounts = ({ counts }: LibraryCountsProps) => (
  <ul className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3">
    {counts.map(({ count, section: { icon, slug, title } }) => {
      const Icon = icon;
      return (
        <li key={slug}>
          <Link
            className="flex items-center gap-3 rounded-xl border bg-card p-4 shadow-panel transition-colors outline-none hover:border-ring/60 focus-visible:ring-[3px] focus-visible:ring-ring/50"
            to={pathOf(slug)}
          >
            <Icon aria-hidden className="size-5 text-muted-foreground" />
            <span className="text-2xl font-semibold tabular-nums">{count}</span>
            <span className="text-sm text-muted-foreground">{title}</span>
          </Link>
        </li>
      );
    })}
  </ul>
);
