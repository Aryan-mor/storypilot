import { useEffect, useState } from "react";
import { ProblemText } from "@/components/problem-text";
import type { Language } from "@packages/db/episodes/languages";
import { Button } from "@packages/ui/components/button";

/** Loads the video when the user asks to watch it, because the file is large. */
export const VideoPlayer = ({
  episodeId,
  language,
}: {
  episodeId: string;
  language?: Language;
}) => {
  const [url, setUrl] = useState("");
  const [problem, setProblem] = useState("");

  useEffect(
    () => () => {
      URL.revokeObjectURL(url);
    },
    [url],
  );

  const load = async (): Promise<void> => {
    const result = await window.storypilot.video.open({ episodeId, language });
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
        aria-label="The video of this episode"
        autoPlay
        className="aspect-[9/16] h-[min(28rem,55vh)] rounded-xl border bg-black shadow-panel"
        controls
        src={url}
      />
    );
  }
  return (
    <>
      <Button
        onClick={() => {
          void load();
        }}
        variant="outline"
      >
        Watch
      </Button>
      <ProblemText problem={problem} />
    </>
  );
};
