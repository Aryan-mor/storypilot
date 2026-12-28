import { ActionMenu } from "@/components/action-menu";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormDialog } from "@/components/form-dialog";
import { TextForm } from "@/components/text-form";
import { useWorldName } from "@/features/worlds/use-worlds";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { Card, CardContent } from "@packages/ui/components/card";
import { LOOK_FIELDS } from "./character-fields";
import { CharacterForm } from "./character-form";
import { FacePhotoForm } from "./face-photo-form";
import { LookPanel } from "./look-panel";
import { SheetPanel } from "./sheet-panel";
import { VoiceForm } from "./voice-form";

interface CharacterCardProps {
  character: CommandOutput<"characters.create">;
  isBusy: boolean;
  onChanged: () => Promise<void>;
}

const CharacterActions = ({ character, onChanged }: Omit<CharacterCardProps, "isBusy">) => {
  const { description, id, kind, name, voice, world } = character;

  return (
    <ActionMenu
      actions={[
        {
          dialog: (control) => (
            <FormDialog
              control={control}
              description="Another outfit or condition of the same person. Scripts can use it when the story calls for it."
              title={`New look of ${name}`}
            >
              {(finish) => (
                <TextForm
                  fields={LOOK_FIELDS}
                  firstText={{ name: "", outfit: "" }}
                  onSubmit={async (text) => {
                    const input = { ...text, characterId: id };
                    const result = await window.storypilot.run("looks.create", input);
                    await onChanged();
                    return finish(problemOf(result));
                  }}
                  submitText="Add look"
                />
              )}
            </FormDialog>
          ),
          label: "Add look",
        },
        {
          dialog: (control) => (
            <FormDialog
              control={control}
              description="After a new description or kind, all sheets of the character need your approval again."
              title="Edit character"
            >
              {(finish) => (
                <CharacterForm
                  firstKind={kind}
                  firstText={{ description, name }}
                  onSubmit={async (text) => {
                    const result = await window.storypilot.run("characters.update", {
                      ...text,
                      id,
                    });
                    await onChanged();
                    return finish(problemOf(result));
                  }}
                  submitText="Save"
                  world={world}
                />
              )}
            </FormDialog>
          ),
          label: "Edit",
        },
        {
          dialog: (control) => (
            <FormDialog
              control={control}
              description="With another voice, what the character says has to be recorded again in every episode."
              title={`Voice of ${name}`}
            >
              {(finish) => (
                <VoiceForm
                  onSubmit={async (nextVoice) => {
                    const input = { id, voice: nextVoice };
                    const result = await window.storypilot.run("characters.chooseVoice", input);
                    await onChanged();
                    return finish(problemOf(result));
                  }}
                  savedVoice={voice}
                />
              )}
            </FormDialog>
          ),
          label: "Voice",
        },
        {
          dialog: (control) => (
            <FormDialog
              control={control}
              description="The identity sheet is drawn with this face, so use a clear photo of an adult. It changes only drawings from now on: the sheets you have stay as they are."
              title={`Face photo of ${name}`}
            >
              {(finish) => (
                <FacePhotoForm character={character} finish={finish} onChanged={onChanged} />
              )}
            </FormDialog>
          ),
          label: "Face photo",
        },
        {
          dialog: (control) => (
            <DeleteDialog
              control={control}
              description="You cannot undo this. The character is deleted from the library and from every project. The picture files stay on this computer."
              name={name}
              onDelete={async () => {
                const result = await window.storypilot.run("characters.delete", { id });
                await onChanged();
                return problemOf(result);
              }}
            />
          ),
          isDestructive: true,
          label: "Delete",
        },
      ]}
      name={name}
    />
  );
};

export const CharacterCard = ({ character, isBusy, onChanged }: CharacterCardProps) => {
  const { description, facePhoto, id, looks, name, voice, world } = character;
  const worldName = useWorldName();

  return (
    <Card className="gap-3 py-4">
      <div className="flex items-start gap-3 ps-4 pe-2.5">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">
            <bdi className="block truncate text-left">{name}</bdi>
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
        <CharacterActions character={character} onChanged={onChanged} />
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
