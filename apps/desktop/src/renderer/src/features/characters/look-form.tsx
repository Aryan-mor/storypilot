import { useState } from "react";
import { PictureFileField } from "@/components/picture-file-field";
import { ProblemText } from "@/components/problem-text";
import { SavedPicture } from "@/components/saved-picture";
import { TextForm } from "@/components/text-form";
import { useWorlds } from "@/features/worlds/use-worlds";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { Button } from "@packages/ui/components/button";
import { LOOK_FIELDS } from "./character-fields";

type Character = CommandOutput<"characters.create">;
type Look = Character["looks"][number];

interface LookFormProps {
  character: Pick<Character, "id" | "kind" | "world">;
  /** Closes the dialog when the problem is empty. */
  finish: (problem: string) => string;
  /** The look to change. A new one is made without it. */
  look?: Look;
  onChanged: () => Promise<void>;
}

/** The words of a look and the reference picture of its outfit. */
export const LookForm = ({ character, finish, look, onChanged }: LookFormProps) => {
  const [file, setFile] = useState<File>();
  const worlds = useWorlds();
  const kinds = worlds.find(({ id }) => id === character.world)?.kinds ?? [];
  const isChild = kinds.find(({ id }) => id === character.kind)?.subject === "child";
  const [removeProblem, setRemoveProblem] = useState("");

  const choosePicture = async (lookId: Look["id"], picture: File): Promise<string> => {
    const bytes = new Uint8Array(await picture.arrayBuffer());
    return problemOf(await window.storypilot.characters.chooseLookReference({ bytes, lookId }));
  };

  const save = async (text: Pick<Look, "name" | "outfit">): Promise<string> => {
    const result = await (look
      ? window.storypilot.run("looks.update", { ...text, id: look.id })
      : window.storypilot.run("looks.create", { ...text, characterId: character.id }));
    if (!result.ok) {
      return result.problem;
    }
    const lookId = result.value.id;
    const problem = file ? await choosePicture(lookId, file) : "";
    // A first look that stayed would move the button of this dialog, and the problem would be lost.
    if (problem && !look) {
      await window.storypilot.run("looks.delete", { id: lookId });
    }
    return problem;
  };

  const remove = async (id: Look["id"]): Promise<void> => {
    const result = await window.storypilot.run("looks.removeReference", { id });
    await onChanged();
    setRemoveProblem(problemOf(result));
  };

  return (
    <TextForm
      extra={
        <div className="space-y-3">
          {isChild ? (
            <p className="text-xs text-pretty text-muted-foreground">
              A child is drawn from words only, without a reference picture.
            </p>
          ) : (
            <PictureFileField
              hint="The outfit sheet takes clothes and condition from this PNG, JPEG or WebP picture, never the face. A few words of outfit are then enough."
              label="Reference picture (optional)"
              onChange={setFile}
            />
          )}
          {look?.referencePicture ? (
            <div className="flex items-end gap-3">
              <SavedPicture
                alt={`Reference picture of ${look.name}`}
                className="max-h-40 rounded-lg border bg-muted object-contain"
                name={look.referencePicture}
              />
              <Button
                onClick={() => {
                  void remove(look.id);
                }}
                size="sm"
                type="button"
                variant="ghost"
              >
                Remove picture
              </Button>
            </div>
          ) : null}
          <ProblemText problem={removeProblem} />
        </div>
      }
      fields={LOOK_FIELDS}
      firstText={{ name: look?.name ?? "", outfit: look?.outfit ?? "" }}
      onSubmit={async (text) => {
        const problem = await save(text);
        await onChanged();
        return finish(problem);
      }}
      submitText={look ? "Save" : "Add look"}
    />
  );
};
