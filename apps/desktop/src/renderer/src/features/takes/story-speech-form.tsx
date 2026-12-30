import { useState } from "react";
import { ProblemText } from "@/components/problem-text";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { languageName, type Language } from "@packages/db/episodes/languages";
import { SPEECH_MODES, type SpeechMode } from "@packages/db/stories/speech-modes";
import { Button } from "@packages/ui/components/button";

interface StorySpeechFormProps {
  onChanged: () => Promise<void>;
  speech: CommandOutput<"stories.getSpeech">;
  storyId: string;
}

const MODE_LABELS: Record<SpeechMode, string> = {
  model: "Model voice",
  recording: "Our recording",
};

/** Configures whether each story language uses the model voice, recordings, or subtitles over another language. */
export const StorySpeechForm = ({ onChanged, speech, storyId }: StorySpeechFormProps) => {
  const [problem, setProblem] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const update = async (
    language: Language,
    change: { mode?: SpeechMode; spokenIn?: Language },
  ): Promise<void> => {
    setIsSaving(true);
    try {
      const result = await window.storypilot.run("stories.setSpeech", {
        id: storyId,
        language,
        ...change,
      });
      setProblem(problemOf(result));
      await onChanged();
    } finally {
      setIsSaving(false);
    }
  };

  const languages = speech.map(({ language }) => language);

  return (
    <section className="space-y-3 rounded-xl border p-4 shadow-panel">
      <div>
        <h2 className="text-sm font-medium">Video speech</h2>
        <p className="text-sm text-muted-foreground">
          Choose how on-camera shots speak in each language. Showing a language over another one
          uses that language&apos;s videos with subtitles only.
        </p>
      </div>
      <div className="space-y-3">
        {speech.map(({ language, mode, spokenIn }) => (
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
            key={language}
          >
            <span className="text-sm font-medium">{languageName(language)}</span>
            <div className="flex flex-wrap items-center gap-2">
              {SPEECH_MODES.map((option) => (
                <Button
                  disabled={isSaving}
                  key={option}
                  onClick={() => {
                    void update(language, { mode: option });
                  }}
                  size="sm"
                  variant={mode === option ? "default" : "outline"}
                >
                  {MODE_LABELS[option]}
                </Button>
              ))}
              {languages.length > 1 ? (
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  Spoken in
                  <select
                    aria-label={`Spoken in for ${languageName(language)}`}
                    className="rounded-md border bg-background px-2 py-1 text-sm text-foreground"
                    disabled={isSaving}
                    onChange={(event) => {
                      const next = languages.find((code) => code === event.target.value);
                      if (next) {
                        void update(language, { spokenIn: next });
                      }
                    }}
                    value={spokenIn}
                  >
                    {languages.map((code) => (
                      <option key={code} value={code}>
                        {languageName(code)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
          </div>
        ))}
      </div>
      <ProblemText problem={problem} />
    </section>
  );
};
