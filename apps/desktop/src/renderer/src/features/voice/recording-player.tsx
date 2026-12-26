import { useEffect, useState } from "react";
import { ProblemText } from "@/components/problem-text";
import type { CommandOutput } from "@packages/core/commands";
import { Button } from "@packages/ui/components/button";

type Recording = NonNullable<CommandOutput<"voice.get">[number]["recording"]>;

const FIRST = { autoPlay: true, index: 0 };

interface RecordingPlayerProps {
  files: Recording["files"];
  title: string;
}

/** Plays the files of one recording after each other. */
export const RecordingPlayer = ({ files, title }: RecordingPlayerProps) => {
  const [urls, setUrls] = useState<readonly string[]>([]);
  const [{ autoPlay, index }, setCurrent] = useState(FIRST);
  const [problem, setProblem] = useState("");

  useEffect(
    () => () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
    },
    [urls],
  );

  const load = async (): Promise<void> => {
    const sounds: Blob[] = [];
    for (const { mediaType, name } of files) {
      const result = await window.storypilot.voice.open(name);
      if (!result.ok) {
        setProblem(result.problem);
        return;
      }
      sounds.push(new Blob([result.audio], { type: mediaType }));
    }
    setProblem("");
    setUrls(sounds.map((sound) => URL.createObjectURL(sound)));
  };

  const url = urls[index];
  if (url) {
    return (
      <audio
        aria-label={title}
        autoPlay={autoPlay}
        className="h-9 max-w-full"
        controls
        onEnded={() => {
          // After the last one it goes back to the first and waits.
          const next = index + 1;
          setCurrent(
            next < urls.length ? { autoPlay: true, index: next } : { ...FIRST, autoPlay: false },
          );
        }}
        src={url}
      />
    );
  }
  return (
    <>
      <Button
        aria-label={`Listen to ${title}`}
        onClick={() => {
          void load();
        }}
        size="sm"
        variant="outline"
      >
        Listen
      </Button>
      <ProblemText problem={problem} />
    </>
  );
};
