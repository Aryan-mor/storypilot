import { MapPin, UsersRound } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { ActionMenu } from "@/components/action-menu";
import { CharacterFace } from "@/features/characters/character-face";
import { useWithWorldName } from "@/features/worlds/world-names";
import { countText } from "@/lib/count-text";
import type { CommandOutput } from "@packages/core/commands";
import { projectActions } from "./project-actions";

const SHOWN_FACES = 6;

interface ProjectCardProps {
  /** The whole library. */
  characters: CommandOutput<"characters.list">;
  onChanged: () => Promise<void>;
  /** The whole library. */
  places: CommandOutput<"places.list">;
  project: CommandOutput<"projects.rename">;
  stories: CommandOutput<"stories.list">;
}

export const ProjectCard = ({
  characters,
  onChanged,
  places,
  project,
  stories,
}: ProjectCardProps) => {
  const { id, name } = project;
  const withWorldName = useWithWorldName();
  const members = characters.filter(({ projectIds }) => projectIds.includes(id));
  const chosenIds = members.map((character) => character.id);
  const storyCount = stories.filter(({ projectId }) => projectId === id).length;
  const placeIds = places
    .filter(({ projectIds }) => projectIds.includes(id))
    .map((place) => place.id);

  const { chooseCharacters, chooseChannels, choosePlaces, remove, rename } = projectActions({
    characters: { chosenIds, items: characters },
    onChanged,
    places: { chosenIds: placeIds, items: places },
    project,
    withWorldName,
  });

  return (
    <li className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-panel">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">
            <bdi className="block truncate text-left" title={name}>
              {name}
            </bdi>
          </h2>
          <p className="text-xs text-muted-foreground">
            {[
              countText(storyCount, "story", "stories"),
              countText(chosenIds.length, "character"),
              countText(placeIds.length, "place"),
            ].join(" · ")}
          </p>
        </div>
        <ActionMenu actions={[chooseChannels, rename, remove]} name={name} />
      </div>
      <ul className="flex h-11 items-center -space-x-2">
        {members.slice(0, SHOWN_FACES).map((character) => (
          <li
            className="flex size-11 items-center justify-center overflow-hidden rounded-full border-2 border-card bg-muted text-muted-foreground"
            key={character.id}
            title={character.name}
          >
            <CharacterFace name={character.name} picture={character.picture} />
          </li>
        ))}
        {members.length > SHOWN_FACES ? (
          <li className="ps-4 text-xs text-muted-foreground">+{members.length - SHOWN_FACES}</li>
        ) : null}
        {members.length === 0 ? (
          <li className="text-sm text-muted-foreground">No characters chosen yet.</li>
        ) : null}
      </ul>
      <div className="mt-auto flex flex-wrap gap-2">
        <ActionButton action={chooseCharacters} icon={UsersRound} />
        <ActionButton action={choosePlaces} icon={MapPin} />
      </div>
    </li>
  );
};
