import { useEffect, useState } from "react";
import { ProblemText } from "@/components/problem-text";
import { Button } from "@packages/ui/components/button";

interface TakePlayerProps {
  takeId: string;
  title: string;
}

/** Loads and plays one shot video on demand, revoking its object URL on unmount. */
export const TakePlayer = ({ takeId, title }: TakePlayerProps) => {
  const [url, setUrl] = useState("");
  const [problem, setProblem] = useState("");

  useEffect(
    () => () => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    },
    [url],
  );

  const load = async (): Promise<void> => {
    const result = await window.storypilot.takes.open({ takeId });
    if (!result.ok) {
      setProblem(result.problem);
      return;
    }
    setProblem("");
    setUrl(URL.createObjectURL(new Blob([result.video], { type: "video/mp4" })));
  };

  if (url) {
    return (
      <video
        aria-label={`Preview of ${title}`}
        autoPlay
        className="aspect-[9/16] h-[min(20rem,45vh)] rounded-lg border bg-black shadow-panel"
        controls
        loop
        playsInline
        src={url}
      />
    );
  }
  return (
    <div className="space-y-1">
      <Button
        onClick={() => {
          void load();
        }}
        size="sm"
        variant="outline"
      >
        Preview
      </Button>
      <ProblemText problem={problem} />
    </div>
  );
};
