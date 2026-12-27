import { Field } from "@/components/field";
import {
  MAX_CAPTION_LENGTH,
  MAX_HASHTAGS,
  MAX_TITLE_LENGTH,
  MIN_HASHTAGS,
  postContent,
  toHashtags,
} from "@packages/core/publish/publish-limits";
import { Input } from "@packages/ui/components/input";
import { Textarea } from "@packages/ui/components/textarea";
import type { DraftText } from "./use-draft-text";

interface TextFieldsProps {
  draft: DraftText;
  onChange: (part: Partial<DraftText>) => void;
  /** Runs when a field is left. */
  onDone: () => void;
}

export const TextFields = ({ draft, onChange, onDone }: TextFieldsProps) => {
  const hashtags = toHashtags(draft.hashtags);
  const captionLength = postContent(draft.caption, hashtags).length;

  return (
    <div className="space-y-4" onBlur={onDone}>
      <Field
        hint={`${String(draft.title.length)} of ${String(MAX_TITLE_LENGTH)}. Only YouTube shows it.`}
        label="Title"
      >
        {({ hintId, id }) => (
          <Input
            aria-describedby={hintId}
            dir="auto"
            id={id}
            maxLength={MAX_TITLE_LENGTH}
            onChange={(event) => {
              onChange({ title: event.target.value });
            }}
            value={draft.title}
          />
        )}
      </Field>
      <Field
        hint={`${String(captionLength)} of ${String(MAX_CAPTION_LENGTH)}, with the hashtags.`}
        label="Caption"
      >
        {({ hintId, id }) => (
          <Textarea
            aria-describedby={hintId}
            aria-invalid={captionLength > MAX_CAPTION_LENGTH}
            className="min-h-32"
            dir="auto"
            id={id}
            onChange={(event) => {
              onChange({ caption: event.target.value });
            }}
            value={draft.caption}
          />
        )}
      </Field>
      <Field
        hint={`${String(hashtags.length)} hashtags, ${String(MIN_HASHTAGS)} to ${String(MAX_HASHTAGS)} are needed.`}
        label="Hashtags"
      >
        {({ hintId, id }) => (
          <Input
            aria-describedby={hintId}
            aria-invalid={hashtags.length > MAX_HASHTAGS}
            dir="auto"
            id={id}
            onChange={(event) => {
              onChange({ hashtags: event.target.value });
            }}
            value={draft.hashtags}
          />
        )}
      </Field>
    </div>
  );
};
