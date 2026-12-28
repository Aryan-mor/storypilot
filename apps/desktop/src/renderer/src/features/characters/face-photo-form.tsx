import { useState } from "react";
import { ChoosePictureForm } from "@/components/choose-picture-dialog";
import { ProblemText } from "@/components/problem-text";
import { SavedPicture } from "@/components/saved-picture";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { Button } from "@packages/ui/components/button";

interface FacePhotoFormProps {
  character: CommandOutput<"characters.create">;
  /** Closes the dialog when the problem is empty. */
  finish: (problem: string) => string;
  onChanged: () => Promise<void>;
}

export const FacePhotoForm = ({
  character: { facePhoto, id, name },
  finish,
  onChanged,
}: FacePhotoFormProps) => {
  const [problem, setProblem] = useState("");

  const remove = async (): Promise<void> => {
    const result = await window.storypilot.run("characters.removeFacePhoto", { id });
    await onChanged();
    setProblem(finish(problemOf(result)));
  };

  return (
    <div className="space-y-4">
      <ChoosePictureForm
        onSubmit={async (bytes) => {
          const input = { bytes, characterId: id };
          const result = await window.storypilot.characters.chooseFacePhoto(input);
          await onChanged();
          return finish(problemOf(result));
        }}
      />
      {facePhoto ? (
        <div className="flex items-end gap-3">
          <SavedPicture
            alt={`Face photo of ${name}`}
            className="max-h-40 rounded-lg border bg-muted object-contain"
            name={facePhoto}
          />
          <Button
            onClick={() => {
              void remove();
            }}
            size="sm"
            variant="ghost"
          >
            Remove photo
          </Button>
        </div>
      ) : null}
      <ProblemText problem={problem} />
    </div>
  );
};
