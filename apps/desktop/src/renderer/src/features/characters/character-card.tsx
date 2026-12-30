import { Link } from "@tanstack/react-router";
import { ActionMenu } from "@/components/action-menu";
import { useWorldName } from "@/features/worlds/use-worlds";
import type { Language } from "@packages/db/episodes/languages";
import { Card, CardContent } from "@packages/ui/components/card";
import { characterActions, type Character } from "./character-actions";
import { LookPanel } from "./look-panel";
import { SheetPanel } from "./sheet-panel";

interface CharacterCardProps {
  character: Character;
  extraLanguages: readonly Language[];
  isBusy: boolean;
  onChanged: () => Promise<void>;
}

const CharacterMenu = ({
  character,
  extraLanguages,
  onChanged,
}: Omit<CharacterCardProps, "isBusy">) => {
  const { addLook, chooseVoice, edit, extraVoices, facePhoto, remove } = characterActions({
    character,
    extraLanguages,
    onChanged,
    onDeleted: onChanged,
  });
  const actions = [addLook, edit, chooseVoice, ...extraVoices, facePhoto, remove];
  return <ActionMenu actions={actions} name={character.name} />;
};

export const CharacterCard = ({
  character,
  extraLanguages,
  isBusy,
  onChanged,
}: CharacterCardProps) => {
  const { description, facePhoto, id, looks, name, voice, world } = character;
  const worldName = useWorldName();

  return (
    <Card className="gap-3 py-4">
      <div className="flex items-start gap-3 ps-4 pe-2.5">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">
            <Link
              className="block truncate underline-offset-4 hover:underline"
              params={{ characterId: id }}
              to="/characters/$characterId"
            >
              <bdi className="block truncate text-left">{name}</bdi>
            </Link>
          </h2>
          <p
            className="truncate text-left text-sm text-muted-foreground"
            dir="auto"
            title={description}
          >
            {description}
          </p>
          <p className="truncate text-left text-xs text-muted-foreground">
            {worldName(world)} ·{" "}
            {voice ? (
              <>
                Voice: <bdi>{voice}</bdi>
              </>
            ) : (
              "No voice yet"
            )}
            {facePhoto ? " · Face photo" : null}
          </p>
        </div>
        <CharacterMenu
          character={character}
          extraLanguages={extraLanguages}
          onChanged={onChanged}
        />
      </div>
      <CardContent className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-4 px-4">
        <SheetPanel
          isBusy={isBusy}
          onChanged={onChanged}
          saved={character}
          sheet={{ characterId: id, kind: "identity" }}
          subject={name}
          title="Identity sheet"
        />
        {looks.map((look) => (
          <LookPanel
            character={character}
            isBusy={isBusy}
            key={look.id}
            look={look}
            onChanged={onChanged}
          />
        ))}
      </CardContent>
    </Card>
  );
};
