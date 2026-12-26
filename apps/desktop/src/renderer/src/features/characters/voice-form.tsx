import { useState } from "react";
import { Field } from "@/components/field";
import { ProblemText } from "@/components/problem-text";
import { VoiceSample } from "@/features/voice/voice-sample";
import { useSaving } from "@/lib/use-saving";
import { MAX_VOICE_LENGTH } from "@packages/core/characters/character-limits";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";

interface VoiceFormProps {
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (voice: string) => Promise<string>;
  savedVoice: string | null;
}

/** Names the voice of a character, which the user can hear before saving it. */
export const VoiceForm = ({ onSubmit, savedVoice }: VoiceFormProps) => {
  const [voice, setVoice] = useState(savedVoice ?? "");
  const { isSaving, problem, submit } = useSaving(() => onSubmit(voice));

  return (
    <div className="space-y-6">
      <form className="space-y-4" onSubmit={submit}>
        <Field
          hint="The name of a voice of the service that you chose for voice, such as Kore or Puck for Gemini."
          label="Voice name"
        >
          {({ hintId, id }) => (
            <Input
              aria-describedby={hintId}
              id={id}
              maxLength={MAX_VOICE_LENGTH}
              onChange={(event) => {
                setVoice(event.target.value);
              }}
              spellCheck={false}
              value={voice}
            />
          )}
        </Field>
        <ProblemText problem={problem} />
        <Button disabled={isSaving || voice.trim() === ""} type="submit">
          Save voice
        </Button>
      </form>
      <VoiceSample voice={voice.trim()} />
    </div>
  );
};
