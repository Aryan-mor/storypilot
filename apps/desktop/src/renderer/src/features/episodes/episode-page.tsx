import { useRouter } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { BackLink } from "@/components/back-link";
import { ChromeStatus } from "@/features/chrome-work/chrome-status";
import { useChromeWork, type ChromeWork } from "@/features/chrome-work/use-chrome-work";
import { PublishPanel } from "@/features/publish/publish-panel";
import { ScriptCard } from "@/features/scripts/script-card";
import { StoryboardPanel } from "@/features/storyboard/storyboard-panel";
import { VideoPanel } from "@/features/video/video-panel";
import { VoicePanel } from "@/features/voice/voice-panel";
import { PageHeader } from "@/layout/page-header";
import type { CommandOutput } from "@packages/core/commands";
import type { PublishView } from "../../../../shared/publish";
import type { VideoState } from "../../../../shared/video";
import type { RecorderState } from "../../../../shared/voice";
import { CastPanel } from "./cast-panel";
import { episodeSteps, firstOpenStep } from "./episode-steps";
import { EpisodeTabs } from "./episode-tabs";
import { episodeTitle } from "./episode-title";
import { NewPictureNotice } from "./new-picture-notice";
import { PlacesPanel } from "./places-panel";

interface EpisodePageProps {
  cast: CommandOutput<"characters.list">;
  chosenPlaces: CommandOutput<"places.list">;
  episode: CommandOutput<"episodes.create">;
  library: {
    characters: CommandOutput<"characters.list">;
    places: CommandOutput<"places.list">;
  };
  savedPublish: PublishView;
  savedRecorder: RecorderState;
  savedScript: CommandOutput<"scripts.get">;
  savedText: CommandOutput<"publish.getText">;
  savedVideo: VideoState;
  savedWork: ChromeWork;
  story: CommandOutput<"stories.rename">;
  storyboard: CommandOutput<"storyboard.get">;
  voiceParts: CommandOutput<"voice.get">;
}

export const EpisodePage = ({
  cast,
  chosenPlaces,
  episode,
  library,
  savedPublish,
  savedRecorder,
  savedScript,
  savedText,
  savedVideo,
  savedWork,
  story,
  storyboard,
  voiceParts,
}: EpisodePageProps) => {
  const router = useRouter();
  const { isBusy, work } = useChromeWork(savedWork);
  // The same function each time, so that the Publish tab asks Postiz only when it opens.
  const reload = useCallback((): Promise<void> => router.invalidate(), [router]);
  const shared = { episodeId: episode.id, isBusy, onChanged: reload };
  const steps = episodeSteps({
    posts: savedPublish.posts,
    script: savedScript.script,
    storyboard,
    video: savedVideo.video,
    voiceParts,
  });
  // Opens at the first step that needs the user and then stays where the user is.
  const [step, setStep] = useState(() => firstOpenStep(steps));
  const openScript = (): void => {
    setStep("script");
  };
  const panel = {
    ...shared,
    onOpenScript: openScript,
    queue: work.queue,
    storyboard,
  };

  return (
    <>
      <BackLink to={`/stories/${story.id}`}>
        <bdi>{story.title}</bdi>
      </BackLink>
      <PageHeader
        summary="Characters come first, then the script, then a picture of each place and shot, the voice and the video. You approve every step."
        title={episodeTitle(episode)}
      />
      <div className="space-y-4">
        <ChromeStatus episodeId={episode.id} work={work} />
        <NewPictureNotice {...shared} storyboard={storyboard} />
        <EpisodeTabs
          contents={{
            characters: (
              <CastPanel
                {...shared}
                cast={cast}
                library={library.characters}
                projectId={story.projectId}
                world={story.world}
              />
            ),
            places: (
              <PlacesPanel
                {...shared}
                chosen={chosenPlaces}
                library={library.places}
                projectId={story.projectId}
                world={story.world}
              >
                <StoryboardPanel {...panel} kind="place" />
              </PlacesPanel>
            ),
            publish: (
              <PublishPanel
                {...shared}
                isOpen={step === "publish"}
                saved={savedPublish}
                savedText={savedText}
                video={savedVideo.video}
              />
            ),
            script: <ScriptCard {...shared} characters={cast} savedScript={savedScript} />,
            shots: <StoryboardPanel {...panel} kind="shot" />,
            video: (
              <VideoPanel episodeId={episode.id} onChanged={shared.onChanged} saved={savedVideo} />
            ),
            voice: (
              <VoicePanel
                episodeId={episode.id}
                onChanged={shared.onChanged}
                onOpenScript={openScript}
                parts={voiceParts}
                savedRecorder={savedRecorder}
              />
            ),
          }}
          current={step}
          onChange={setStep}
          steps={steps}
        />
      </div>
    </>
  );
};
