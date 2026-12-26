import { useEffect, useState } from "react";
import { Field } from "@/components/field";
import { ProblemText } from "@/components/problem-text";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import { MAX_SAMPLE_LENGTH } from "../../../../shared/voice-limits";

const FIRST_TEXT = "Hello! This is the voice of your stories.";

interface VoiceSampleProps {
  /** Without it, the voice that is chosen for the app speaks. Nothing is spoken while it is empty. */
  voice?: string;
}

/** Speaks a text with the chosen service, so the user can hear it before making a story. */
export const VoiceSample = ({ voice }: VoiceSampleProps) => {
  const [text, setText] = useState(FIRST_TEXT);
  const [audioUrl, setAudioUrl] = useState("");
  const [problem, setProblem] = useState("");
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(
    () => () => {
      URL.revokeObjectURL(audioUrl);
    },
    [audioUrl],
  );

  const speak = async (): Promise<void> => {
    setIsSpeaking(true);
    const result = await window.storypilot.voice.speakSample({ text, voice });
    setIsSpeaking(false);
    setProblem(result.ok ? "" : result.problem);
    setAudioUrl(
      result.ok ? URL.createObjectURL(new Blob([result.audio], { type: result.mediaType })) : "",
    );
  };

  return (
    <div className="space-y-4">
      <Field
        hint="Write in the language of your stories. Each try uses at least one request."
        label="Try it"
      >
        {({ hintId, id }) => (
          <Input
            aria-describedby={hintId}
            dir="auto"
            id={id}
            maxLength={MAX_SAMPLE_LENGTH}
            onChange={(event) => {
              setText(event.target.value);
            }}
            value={text}
          />
        )}
      </Field>
      <ProblemText problem={problem} />
      <div className="flex flex-wrap items-center gap-4">
        <Button
          disabled={isSpeaking || text.trim() === "" || voice === ""}
          onClick={() => {
            void speak();
          }}
          variant="outline"
        >
          {isSpeaking ? "Speaking…" : "Speak"}
        </Button>
        {audioUrl ? <audio autoPlay className="h-9" controls src={audioUrl} /> : null}
      </div>
    </div>
  );
};
