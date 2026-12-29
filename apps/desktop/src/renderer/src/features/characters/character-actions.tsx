import type { MenuAction } from "@/components/action-menu";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormDialog } from "@/components/form-dialog";
import { TextForm } from "@/components/text-form";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { LOOK_FIELDS } from "./character-fields";
import { CharacterForm } from "./character-form";
import { FacePhotoForm } from "./face-photo-form";
import { VoiceForm } from "./voice-form";

export type Character = CommandOutput<"characters.create">;

interface CharacterActionsOptions {
  character: Character;
  onChanged: () => Promise<void>;
  onDeleted: () => Promise<void>;
}

/** Everything the user can do with a character, apart from its sheets. */
export const characterActions = ({ character, onChanged, onDeleted }: CharacterActionsOptions) => {
  const { description, id, kind, name, voice, world } = character;

  const addLook: MenuAction = {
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
  };

  const edit: MenuAction = {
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
              const result = await window.storypilot.run("characters.update", { ...text, id });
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
  };

  const chooseVoice: MenuAction = {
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
  };

  const extraVoice = (language: "en" | "fa", title: string): MenuAction => ({
    dialog: (control) => (
      <FormDialog
        control={control}
        description="This voice is only for that language. The source language keeps the voice above."
        title={`${title} voice of ${name}`}
      >
        {(finish) => (
          <VoiceForm
            onSubmit={async (nextVoice) => {
              const input = { id, language, voice: nextVoice };
              const result = await window.storypilot.run("characters.chooseVoice", input);
              await onChanged();
              return finish(problemOf(result));
            }}
            savedVoice={
              character.extraVoices.find((row) => row.language === language)?.voice ?? null
            }
          />
        )}
      </FormDialog>
    ),
    label: `${title} voice`,
  });

  const facePhoto: MenuAction = {
    dialog: (control) => (
      <FormDialog
        control={control}
        description="The identity sheet is drawn with this face, so use a clear photo of an adult or an animal. A child is drawn from words only. It changes only drawings from now on: the sheets you have stay as they are."
        title={`Face photo of ${name}`}
      >
        {(finish) => <FacePhotoForm character={character} finish={finish} onChanged={onChanged} />}
      </FormDialog>
    ),
    label: "Face photo",
  };

  const remove: MenuAction = {
    dialog: (control) => (
      <DeleteDialog
        control={control}
        description="You cannot undo this. The character is deleted from the library and from every project. The picture files stay on this computer."
        name={name}
        onDelete={async () => {
          const result = await window.storypilot.run("characters.delete", { id });
          await (result.ok ? onDeleted() : onChanged());
          return problemOf(result);
        }}
      />
    ),
    isDestructive: true,
    label: "Delete",
  };

  return {
    addLook,
    chooseVoice,
    edit,
    englishVoice: extraVoice("en", "English"),
    facePhoto,
    persianVoice: extraVoice("fa", "Persian"),
    remove,
  };
};
