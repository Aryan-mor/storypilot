import { useEffect, useRef, useState } from "react";
import { Field } from "@/components/field";
import { ProblemText } from "@/components/problem-text";
import type { Language } from "@packages/db/episodes/languages";

const STEP_MS = 100;

interface CoverPickerProps {
  coverMs: number;
  episodeId: string;
  language?: Language;
  onChange: (coverMs: number) => void;
  /** Runs when the slider is let go. */
  onDone: () => void;
}

/** A slider over the video, for the frame that Instagram shows as the cover. */
export const CoverPicker = ({
  coverMs,
  episodeId,
  language,
  onChange,
  onDone,
}: CoverPickerProps) => {
  const video = useRef<HTMLVideoElement>(null);
  const [url, setUrl] = useState("");
  const [problem, setProblem] = useState("");
  const [lengthMs, setLengthMs] = useState(0);

  useEffect(() => {
    let isGone = false;
    let made = "";
    void window.storypilot.video.open({ episodeId, language }).then((result) => {
      if (isGone) {
        return;
      }
      if (!result.ok) {
        setProblem(result.problem);
        return;
      }
      made = URL.createObjectURL(new Blob([result.video], { type: "video/mp4" }));
      setUrl(made);
    });
    return () => {
      isGone = true;
      URL.revokeObjectURL(made);
    };
  }, [episodeId, language]);

  useEffect(() => {
    if (video.current && lengthMs > 0) {
      video.current.currentTime = coverMs / 1000;
    }
  }, [coverMs, lengthMs]);

  if (!url) {
    return <ProblemText problem={problem} />;
  }
  return (
    <div className="flex flex-wrap items-end gap-4">
      <video
        aria-label="The cover frame"
        className="aspect-[9/16] h-56 rounded-xl border bg-black shadow-panel"
        muted
        onLoadedMetadata={(event) => {
          const length = Math.floor(event.currentTarget.duration * 1000);
          setLengthMs(length);
          // A video that was made again can be shorter, and what is sent is what the slider shows.
          if (coverMs > length) {
            onChange(length);
          }
        }}
        preload="auto"
        ref={video}
        src={url}
      />
      <div className="min-w-60 flex-1">
        <Field hint="YouTube picks its own cover." label="Cover for Instagram">
          {({ hintId, id }) => (
            <input
              aria-describedby={hintId}
              aria-valuetext={`${(coverMs / 1000).toFixed(1)} seconds`}
              className="w-full accent-primary"
              id={id}
              max={lengthMs}
              min={0}
              onBlur={onDone}
              onChange={(event) => {
                onChange(Number(event.target.value));
              }}
              onPointerUp={onDone}
              step={STEP_MS}
              type="range"
              value={coverMs}
            />
          )}
        </Field>
      </div>
    </div>
  );
};
