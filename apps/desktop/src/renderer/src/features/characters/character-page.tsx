import { useRouter } from "@tanstack/react-router";
import { AudioLines, Pencil, Plus, ScanFace } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { ActionMenu } from "@/components/action-menu";
import { BackLink } from "@/components/back-link";
import { SavedPicture } from "@/components/saved-picture";
import { ChromeStatus } from "@/features/chrome-work/chrome-status";
import { useChromeWork, type ChromeWork } from "@/features/chrome-work/use-chrome-work";
import { useWorldName, useWorlds } from "@/features/worlds/use-worlds";
import { NotFoundPage } from "@/layout/not-found-page";
import { PageHeader } from "@/layout/page-header";
import { CHARACTERS } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import type { Language } from "@packages/db/episodes/languages";
import { characterActions, type Character } from "./character-actions";
import { kindNameOf } from "./character-filters";
import { LookSection } from "./look-section";
import { SheetPanel } from "./sheet-panel";

const Facts = ({ description, facePhoto, name, voice }: Character) => (
  <div className="space-y-4 rounded-xl border bg-card p-4 shadow-panel">
    <div>
      <h2 className="text-sm font-medium">Description</h2>
      <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground" dir="auto">
        {description}
      </p>
    </div>
    <div>
      <h2 className="text-sm font-medium">Voice</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {voice ? <bdi>{voice}</bdi> : "No voice yet"}
      </p>
    </div>
    {facePhoto ? (
      <div>
        <h2 className="text-sm font-medium">Face photo</h2>
        <SavedPicture
          alt={`Face photo of ${name}`}
          className="mt-2 max-h-32 rounded-lg border bg-muted object-contain"
          key={facePhoto}
          name={facePhoto}
        />
      </div>
    ) : null}
  </div>
);

interface CharacterPageProps {
  characterId: string;
  characters: CommandOutput<"characters.list">;
  extraLanguages: readonly Language[];
  savedWork: ChromeWork;
}

/** Everything about one character. */
export const CharacterPage = ({
  characterId,
  characters,
  extraLanguages,
  savedWork,
}: CharacterPageProps) => {
  const router = useRouter();
  const reload = (): Promise<void> => router.invalidate();
  const { isBusy, work } = useChromeWork(savedWork);
  const worlds = useWorlds();
  const worldName = useWorldName();
  const character = characters.find(({ id }) => id === characterId);

  if (!character) {
    return <NotFoundPage />;
  }
  const { id, name, world } = character;
  const { addLook, chooseVoice, edit, extraVoices, facePhoto, remove } = characterActions({
    character,
    extraLanguages,
    onChanged: reload,
    onDeleted: () => router.navigate({ to: `/${CHARACTERS.slug}` }),
  });

  return (
    <>
      <BackLink to={`/${CHARACTERS.slug}`}>All characters</BackLink>
      <PageHeader
        action={
          <>
            <ActionButton action={addLook} icon={Plus} variant="default" />
            <ActionButton action={edit} icon={Pencil} />
            <ActionButton action={chooseVoice} icon={AudioLines} />
            {extraVoices.map((action) => (
              <ActionButton action={action} icon={AudioLines} key={action.label} />
            ))}
            <ActionButton action={facePhoto} icon={ScanFace} />
            <ActionMenu actions={[remove]} name={name} />
          </>
        }
        summary={[worldName(world), kindNameOf(worlds, character)].filter(Boolean).join(" · ")}
        title={name}
      />
      <div className="space-y-8">
        <ChromeStatus work={work} />
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
          <div className="rounded-xl border bg-card p-3 shadow-panel">
            <SheetPanel
              isBusy={isBusy}
              onChanged={reload}
              saved={character}
              sheet={{ characterId: id, kind: "identity" }}
              subject={name}
              title="Identity sheet"
            />
          </div>
          <Facts {...character} />
        </div>
        <LookSection addLook={addLook} character={character} isBusy={isBusy} onChanged={reload} />
      </div>
    </>
  );
};
