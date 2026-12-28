import { useState } from "react";
import { Field } from "@/components/field";
import type { FormDialogProps } from "@/components/form-dialog";
import { ProblemText } from "@/components/problem-text";
import { useSaving } from "@/lib/use-saving";
import { PICTURE_MEDIA_TYPES } from "@packages/protocol/picture-options";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";

const BEST_SHAPES = { tall: "A tall 9:16", wide: "A wide 16:9" } as const;

/** Returns the problem, or an empty text when the picture was saved. */
export type ChoosePicture = (bytes: Uint8Array<ArrayBuffer>) => Promise<string>;

interface ChoosePictureFormProps {
  isBusy?: boolean;
  onSubmit: ChoosePicture;
}

/** A file field with its button, for a dialog that shows more than the choice. */
export const ChoosePictureForm = ({ isBusy = false, onSubmit }: ChoosePictureFormProps) => {
  const [file, setFile] = useState<File>();
  const { isSaving, problem, submit } = useSaving(async () =>
    file ? onSubmit(new Uint8Array(await file.arrayBuffer())) : "",
  );

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Field label="Picture file">
        {({ id }) => (
          <Input
            accept={PICTURE_MEDIA_TYPES.join(",")}
            id={id}
            onChange={(event) => {
              setFile(event.target.files?.[0]);
            }}
            type="file"
          />
        )}
      </Field>
      <ProblemText problem={problem} />
      <Button disabled={isBusy || isSaving || !file} type="submit">
        Use this picture
      </Button>
    </form>
  );
};

interface ChoosePictureDialogOptions {
  /** What happens to the picture, when it does not wait for an approval. */
  effect?: string;
  isBusy: boolean;
  /** Which picture is chosen. */
  name: string;
  onChoose: ChoosePicture;
  shape: keyof typeof BEST_SHAPES;
}

/** The dialog that takes a picture of the user's own, for a button or a menu. */
export const choosePictureDialog = ({
  effect = "It replaces any picture that is there and needs your approval.",
  isBusy,
  name,
  onChoose,
  shape,
}: ChoosePictureDialogOptions): Pick<FormDialogProps, "children" | "description" | "title"> => ({
  children: (finish) => (
    <ChoosePictureForm isBusy={isBusy} onSubmit={async (bytes) => finish(await onChoose(bytes))} />
  ),
  description: `${BEST_SHAPES[shape]} PNG, JPEG or WebP picture fits best. ${effect}`,
  title: `Choose the ${name}`,
});
