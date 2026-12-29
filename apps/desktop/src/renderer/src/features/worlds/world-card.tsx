import { Link } from "@tanstack/react-router";
import { ActionMenu, type MenuAction } from "@/components/action-menu";
import { OutfitImage } from "./outfit-image";
import { builtInOutfit } from "./outfit-pictures";
import type { WorldView } from "./use-worlds";
import { WORLD_PATH } from "./world-actions";
import { MEDIUM_TITLES } from "./world-fields";

const SHOWN_OUTFITS = 4;

export const worldSummary = ({ isBuiltIn, medium }: WorldView): string =>
  isBuiltIn ? `${MEDIUM_TITLES[medium]} · Comes with StoryPilot` : MEDIUM_TITLES[medium];

/** A world at a glance. The whole card leads to its page. */
export const WorldCard = ({ actions, world }: { actions: MenuAction[]; world: WorldView }) => {
  const { id, kinds, name } = world;

  return (
    <li className="relative flex flex-col gap-3 rounded-xl border bg-card p-3 shadow-panel transition-colors has-[a:hover]:bg-accent/60">
      <div className="flex h-28 items-center gap-1.5 overflow-hidden">
        {/* An animal has no outfit picture to show, and neither has a child kind without one. */}
        {kinds
          .filter(
            (kind) =>
              kind.subject === "adult" ||
              (kind.subject === "child" &&
                (kind.picture !== null || builtInOutfit(id, kind.id) !== undefined)),
          )
          .slice(0, SHOWN_OUTFITS)
          .map((kind) => (
            <div
              className="flex aspect-[9/16] h-full items-center justify-center overflow-hidden rounded-md border bg-muted"
              key={kind.id}
              title={kind.name}
            >
              <OutfitImage
                alt={`Outfit of ${kind.name}`}
                className="size-full object-contain"
                kind={kind}
                worldId={id}
              />
            </div>
          ))}
        {kinds.length === 0 ? <p className="text-sm text-muted-foreground">No kinds yet.</p> : null}
      </div>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Link
            className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50"
            params={{ worldId: id }}
            to={WORLD_PATH}
          >
            <bdi className="block truncate text-left font-medium" title={name}>
              {name}
            </bdi>
          </Link>
          <p className="truncate text-xs text-muted-foreground">{worldSummary(world)}</p>
          <p className="truncate text-xs text-muted-foreground">
            {kinds.map((kind) => kind.name).join(", ")}
          </p>
        </div>
        {/* Above the link that covers the card. */}
        <div className="relative">
          <ActionMenu actions={actions} name={name} />
        </div>
      </div>
    </li>
  );
};
