import { useState, type SyntheticEvent } from "react";
import { Field } from "@/components/field";
import { OptionField } from "@/components/option-field";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { MAX_PROMPT_LENGTH, MAX_REFERENCES } from "@packages/protocol/limits";
import {
  PICTURE_MEDIA_TYPES,
  PICTURE_SHAPES,
  PICTURE_SIZES,
  type PictureShape,
  type PictureSize,
} from "@packages/protocol/picture-options";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import { Textarea } from "@packages/ui/components/textarea";
import type { PictureInput } from "../../../../shared/pictures";

const SHAPE_TITLES = {
  "1:1": "Square 1:1",
  "9:16": "Tall 9:16",
  "16:9": "Wide 16:9",
} as const satisfies Record<PictureShape, string>;

const SIZE_TITLES = { "1k": "1K", "2k": "2K" } as const satisfies Record<PictureSize, string>;

const NO_STORY = "none";

const readFile = async (file: File): Promise<PictureInput["references"][number]> => ({
  bytes: new Uint8Array(await file.arrayBuffer()),
  mediaType: file.type,
});

interface PictureFormProps {
  isBusy: boolean;
  stories: CommandOutput<"stories.list">;
}

/** Asks for one picture, so the user can see Flow work before making a story. */
export const PictureForm = ({ isBusy, stories }: PictureFormProps) => {
  const [prompt, setPrompt] = useState("");
  const [shape, setShape] = useState<PictureShape>("9:16");
  const [size, setSize] = useState<PictureSize>("2k");
  const [files, setFiles] = useState<readonly File[]>([]);
  const [chosenStory, setChosenStory] = useState<string>(NO_STORY);
  const [problem, setProblem] = useState("");

  const storyId = stories.find(({ id }) => id === chosenStory)?.id;

  const start = async (): Promise<void> => {
    const references = await Promise.all(files.map(readFile));
    const result = await window.storypilot.pictures.start({
      references,
      request: { prompt, shape, size },
      storyId,
    });
    setProblem(problemOf(result));
  };

  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    void start();
  };

  return (
    <form className="space-y-5" onSubmit={submit}>
      {stories.length > 0 ? (
        <OptionField
          label="Story"
          onChange={setChosenStory}
          options={[NO_STORY, ...stories.map(({ id }) => id)]}
          titleOf={(option) =>
            stories.find(({ id }) => id === option)?.title ?? "None, only a test"
          }
          value={storyId ?? NO_STORY}
        />
      ) : null}
      <Field label="What should the picture show?">
        {({ id }) => (
          <Textarea
            className="max-h-60"
            dir="auto"
            id={id}
            maxLength={MAX_PROMPT_LENGTH}
            onChange={(event) => {
              setPrompt(event.target.value);
            }}
            value={prompt}
          />
        )}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <OptionField
          label="Shape"
          onChange={setShape}
          options={PICTURE_SHAPES}
          titleOf={(option) => SHAPE_TITLES[option]}
          value={shape}
        />
        <OptionField
          label="Size"
          onChange={setSize}
          options={PICTURE_SIZES}
          titleOf={(option) => SIZE_TITLES[option]}
          value={size}
        />
      </div>
      <Field
        hint={`Optional, up to ${MAX_REFERENCES}. They are added to Flow in this order.`}
        label="Reference pictures"
      >
        {({ hintId, id }) => (
          <Input
            accept={PICTURE_MEDIA_TYPES.join(",")}
            aria-describedby={hintId}
            id={id}
            multiple
            onChange={(event) => {
              setFiles([...(event.target.files ?? [])]);
            }}
            type="file"
          />
        )}
      </Field>
      {problem ? (
        <p className="text-sm break-words text-destructive" role="alert">
          {problem}
        </p>
      ) : null}
      <Button disabled={isBusy || prompt.trim() === ""} type="submit">
        Prepare in Flow
      </Button>
    </form>
  );
};
