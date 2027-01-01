import { useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { BackLink } from "@/components/back-link";
import { FlowScenesPanel } from "@/features/flow-video/flow-scenes-panel";
import { PublishPanel } from "@/features/publish/publish-panel";
import { ScriptCard } from "@/features/scripts/script-card";
import { VersionCard } from "@/features/scripts/version-card";
import { StoryboardPanel } from "@/features/storyboard/storyboard-panel";
import { TakesPanel } from "@/features/takes/takes-panel";
import { VideoPanel } from "@/features/video/video-panel";
import { VoicePanel } from "@/features/voice/voice-panel";
import { useWork, type Work } from "@/features/work/use-work";
import { WorkStatus } from "@/features/work/work-status";
import { PageHeader } from "@/layout/page-header";
import { problemOf, valueOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { languageName, type Language } from "@packages/db/episodes/languages";
import { Button } from "@packages/ui/components/button";
import type { PublishView } from "../../../../shared/publish";
import type { TakesState } from "../../../../shared/takes";
import type { VideoState } from "../../../../shared/video";
import type { RecorderState } from "../../../../shared/voice";
import { CastPanel } from "./cast-panel";
import { episodeSteps, firstOpenStep } from "./episode-steps";
import { EpisodeTabs } from "./episode-tabs";
import { episodeTitle } from "./episode-title";
import { NewPictureNotice } from "./new-picture-notice";
import { PlacesPanel } from "./places-panel";

const languagesOf = (story: CommandOutput<"stories.list">[number]): Language[] => [
  ...(story.originalLanguage === null ? [] : [story.originalLanguage]),
  ...story.languages.filter((language) => language !== story.originalLanguage),
];

const scriptStep = (
  isExtra: boolean,
  version: CommandOutput<"scripts.getVersion">,
  script: CommandOutput<"scripts.get">["script"],
) => {
  if (!isExtra) {
    return script;
  }
  return version ? { approvedAt: version.approvedAt } : null;
};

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
  savedTakes: TakesState;
  savedText: CommandOutput<"publish.getText">;
  savedVideo: VideoState;
  savedWork: Work;
  speech: CommandOutput<"stories.getSpeech">;
  story: CommandOutput<"stories.list">[number];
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
  savedTakes,
  savedText,
  savedVideo,
  savedWork,
  speech,
  story,
  storyboard,
  voiceParts,
}: EpisodePageProps) => {
  const router = useRouter();
  const { isBusy, work } = useWork(savedWork);
  const reload = useCallback((): Promise<void> => router.invalidate(), [router]);
  const languages = languagesOf(story);
  // Until an old story gets its original language, its first language stands in for the tabs.
  const source = story.originalLanguage ?? languages[0] ?? "en";
  const [spoken, setSpoken] = useState<Language>(source);
  const [version, setVersion] = useState<CommandOutput<"scripts.getVersion">>(null);
  const [extraParts, setExtraParts] = useState(voiceParts);
  const [extraVideo, setExtraVideo] = useState(savedVideo);
  const [extraText, setExtraText] = useState(savedText);
  const [extraPublish, setExtraPublish] = useState(savedPublish);
  const [visualsProblem, setVisualsProblem] = useState("");
  const isExtra = spoken !== source;

  useEffect(() => {
    if (!isExtra) {
      return;
    }
    void Promise.all([
      window.storypilot.run("scripts.getVersion", { episodeId: episode.id, language: spoken }),
      window.storypilot.run("voice.get", { episodeId: episode.id, language: spoken }),
      window.storypilot.video.read({ episodeId: episode.id, language: spoken }),
      window.storypilot.run("publish.getText", { episodeId: episode.id, language: spoken }),
      window.storypilot.publish.read({ episodeId: episode.id, language: spoken }),
    ]).then(([nextVersion, nextParts, nextVideo, nextText, nextPublish]) => {
      setVersion(valueOf(nextVersion));
      setExtraParts(valueOf(nextParts));
      setExtraVideo(nextVideo);
      setExtraText(valueOf(nextText));
      setExtraPublish(nextPublish);
    });
  }, [episode.id, isExtra, savedPublish, savedRecorder, savedScript, savedVideo, spoken]);

  const shared = { episodeId: episode.id, isBusy, onChanged: reload };
  const shownParts = isExtra ? extraParts : voiceParts;
  const shownVideo = isExtra ? extraVideo : savedVideo;
  const shownText = isExtra ? extraText : savedText;
  const shownPublish = isExtra ? extraPublish : savedPublish;
  const spokenIn = speech.find((entry) => entry.language === spoken)?.spokenIn ?? spoken;
  const steps = episodeSteps({
    posts: shownPublish.posts,
    script: scriptStep(isExtra, version, savedScript.script),
    spokenIn,
    storyboard,
    takes: savedTakes.shots,
    video: shownVideo.video,
    visuals: episode.visuals,
    voiceParts: shownParts,
  });
  const [step, setStep] = useState(() => firstOpenStep(steps));
  // A step can go away while it is open, for example when an agent removes the positions.
  const fallback = step === "scenes" ? "shots" : "video";
  const activeStep = steps.some(({ id }) => id === step) ? step : fallback;
  const openScript = (): void => {
    setStep("script");
  };
  const setVisuals = async (visuals: "pictures" | "video"): Promise<void> => {
    const result = await window.storypilot.run("episodes.setVisuals", { id: episode.id, visuals });
    setVisualsProblem(problemOf(result));
    await reload();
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
        summary={`Characters come first, then the script, then a picture of each place and shot, the voice and the video. You approve every step. This story aims for ${String(story.minSeconds)} to ${String(story.maxSeconds)} seconds, counting the end card in the maximum.`}
        title={episodeTitle(episode)}
      />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Episode style:</span>
          <Button
            onClick={() => {
              void setVisuals("pictures");
            }}
            size="sm"
            variant={episode.visuals === "pictures" ? "default" : "outline"}
          >
            Pictures
          </Button>
          <Button
            onClick={() => {
              void setVisuals("video");
            }}
            size="sm"
            variant={episode.visuals === "video" ? "default" : "outline"}
          >
            Video shots
          </Button>
          {visualsProblem ? (
            <span className="text-xs text-destructive" role="alert">
              {visualsProblem}
            </span>
          ) : null}
        </div>
        {savedScript.script?.approvedAt && languages.length > 1 ? (
          <div className="flex flex-wrap gap-2">
            {languages.map((language) => (
              <Button
                key={language}
                onClick={() => {
                  setSpoken(language);
                }}
                size="sm"
                variant={spoken === language ? "default" : "outline"}
              >
                {languageName(language)}
              </Button>
            ))}
          </div>
        ) : null}
        <WorkStatus episodeId={episode.id} work={work} />
        <NewPictureNotice {...shared} storyboard={storyboard} />
        <EpisodeTabs
          contents={{
            characters: (
              <CastPanel
                {...shared}
                cast={cast}
                extraLanguages={languages.filter((language) => language !== source)}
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
                key={spoken}
                {...shared}
                isOpen={step === "publish"}
                language={spoken}
                saved={shownPublish}
                savedText={shownText}
                video={shownVideo.video}
              />
            ),
            scenes: <StoryboardPanel {...panel} kind="scene" />,
            script:
              isExtra && savedScript.script ? (
                <VersionCard
                  {...shared}
                  characters={cast}
                  language={spoken}
                  script={savedScript.script}
                  version={version}
                />
              ) : (
                <ScriptCard {...shared} characters={cast} savedScript={savedScript} />
              ),
            shots: <StoryboardPanel {...panel} kind="shot" />,
            takes: (
              <TakesPanel
                characters={cast}
                episodeId={episode.id}
                language={spoken}
                onChanged={shared.onChanged}
                saved={savedTakes}
                speech={speech}
              />
            ),
            video: (
              <div className="space-y-8">
                <FlowScenesPanel
                  episodeId={episode.id}
                  onChanged={shared.onChanged}
                  shots={storyboard.shots}
                />
                <VideoPanel
                  episodeId={episode.id}
                  language={spoken}
                  onChanged={shared.onChanged}
                  saved={shownVideo}
                />
              </div>
            ),
            voice: (
              <VoicePanel
                episodeId={episode.id}
                isExtra={isExtra}
                language={spoken}
                onChanged={shared.onChanged}
                onOpenScript={openScript}
                parts={shownParts}
                savedRecorder={savedRecorder}
              />
            ),
          }}
          current={activeStep}
          onChange={setStep}
          steps={steps}
        />
      </div>
    </>
  );
};
