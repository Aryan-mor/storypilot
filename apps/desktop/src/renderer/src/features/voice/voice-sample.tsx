import { useEffect, useState } from "react";
import { Field } from "@/components/field";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import { MAX_SAMPLE_LENGTH } from "../../../../shared/voice-limits";

const FIRST_TEXT = "Hello! This is the voice of your stories.";

/** Speaks a text with the saved service, so the user can hear it before making a story. */
export const VoiceSample = () => {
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
    const result = await window.storypilot.voice.speakSample(text);
    setIsSpeaking(false);
    setProblem(result.ok ? "" : result.problem);
    setAudioUrl(
      result.ok ? URL.createObjectURL(new Blob([result.audio], { type: result.mediaType })) : "",
    );
  };

  return (
    <div className="space-y-4 border-t pt-5">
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
      {problem ? (
        <p className="text-sm break-words text-destructive" role="alert">
          {problem}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        <Button
          disabled={isSpeaking || text.trim() === ""}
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
