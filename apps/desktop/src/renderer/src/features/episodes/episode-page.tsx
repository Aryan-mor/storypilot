import { useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { BackLink } from "@/components/back-link";
import { ChromeStatus } from "@/features/chrome-work/chrome-status";
import { useChromeWork, type ChromeWork } from "@/features/chrome-work/use-chrome-work";
import { PublishPanel } from "@/features/publish/publish-panel";
import { ScriptCard } from "@/features/scripts/script-card";
import { VersionCard } from "@/features/scripts/version-card";
import { StoryboardPanel } from "@/features/storyboard/storyboard-panel";
import { VideoPanel } from "@/features/video/video-panel";
import { VoicePanel } from "@/features/voice/voice-panel";
import { PageHeader } from "@/layout/page-header";
import { valueOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import type { EpisodeCoverView } from "@packages/core/episode-covers/episode-cover-commands";
import { Button } from "@packages/ui/components/button";
import type { PublishView } from "../../../../shared/publish";
import type { VideoState } from "../../../../shared/video";
import type { RecorderState } from "../../../../shared/voice";
import { CastPanel } from "./cast-panel";
import { CoverPanel } from "./cover-panel";
import { episodeSteps, firstOpenStep } from "./episode-steps";
import { EpisodeTabs } from "./episode-tabs";
import { episodeTitle } from "./episode-title";
import { NewPictureNotice } from "./new-picture-notice";
import { PlacesPanel } from "./places-panel";

const LANGUAGE_NAME = { en: "English", fa: "Persian" } as const;

const sourceOf = (
  language: "en" | "fa" | null,
  script: { hook: string; question: string } | null | undefined,
): "en" | "fa" => {
  const sample =
    script?.question !== undefined && script.question !== ""
      ? script.question
      : (script?.hook ?? "");
  return language ?? (sample !== "" && /\p{Script=Arabic}/u.test(sample) ? "fa" : "en");
};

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
  savedCovers: readonly EpisodeCoverView[];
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
  savedCovers,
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
  const reload = useCallback((): Promise<void> => router.invalidate(), [router]);
  const source = sourceOf(savedScript.language, savedScript.script);
  const extra = source === "fa" ? "en" : "fa";
  const [spoken, setSpoken] = useState<"en" | "fa">(source);
  const [version, setVersion] = useState<CommandOutput<"scripts.getVersion">>(null);
  const [extraParts, setExtraParts] = useState(voiceParts);
  const [extraVideo, setExtraVideo] = useState(savedVideo);
  const [extraText, setExtraText] = useState(savedText);
  const [extraPublish, setExtraPublish] = useState(savedPublish);
  const isExtra = spoken !== source;

  useEffect(() => {
    if (!isExtra) {
      return;
    }
    void Promise.all([
      window.storypilot.run("scripts.getVersion", { episodeId: episode.id, language: extra }),
      window.storypilot.run("voice.get", { episodeId: episode.id, language: extra }),
      window.storypilot.video.read({ episodeId: episode.id, language: extra }),
      window.storypilot.run("publish.getText", { episodeId: episode.id, language: extra }),
      window.storypilot.publish.read({ episodeId: episode.id, language: extra }),
    ]).then(([nextVersion, nextParts, nextVideo, nextText, nextPublish]) => {
      setVersion(valueOf(nextVersion));
      setExtraParts(valueOf(nextParts));
      setExtraVideo(nextVideo);
      setExtraText(valueOf(nextText));
      setExtraPublish(nextPublish);
    });
  }, [episode.id, extra, isExtra, savedPublish, savedRecorder, savedScript, savedVideo]);

  const shared = { episodeId: episode.id, isBusy, onChanged: reload };
  const shownParts = isExtra ? extraParts : voiceParts;
  const shownVideo = isExtra ? extraVideo : savedVideo;
  const shownText = isExtra ? extraText : savedText;
  const shownPublish = isExtra ? extraPublish : savedPublish;
  const cover = savedCovers.find(({ language: coverLanguage }) => coverLanguage === spoken);
  const steps = episodeSteps({
    cover,
    posts: shownPublish.posts,
    script: scriptStep(isExtra, version, savedScript.script),
    storyboard,
    video: shownVideo.video,
    voiceParts: shownParts,
  });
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
        summary={`Characters come first, then the script, then a picture of each place and shot, the voice and the video. You approve every step. This story aims for ${String(story.minSeconds)} to ${String(story.maxSeconds)} seconds, counting the end card in the maximum.`}
        title={episodeTitle(episode)}
      />
      <div className="space-y-4">
        {savedScript.script?.approvedAt ? (
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                setSpoken(source);
              }}
              size="sm"
              variant={spoken === source ? "default" : "outline"}
            >
              {LANGUAGE_NAME[source]}
            </Button>
            <Button
              onClick={() => {
                setSpoken(extra);
              }}
              size="sm"
              variant={spoken === extra ? "default" : "outline"}
            >
              {LANGUAGE_NAME[extra]}
            </Button>
          </div>
        ) : null}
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
            cover: cover ? <CoverPanel {...shared} language={spoken} saved={cover} /> : null,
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
                cover={cover}
                isOpen={step === "publish"}
                language={spoken}
                saved={shownPublish}
                savedText={shownText}
                video={shownVideo.video}
              />
            ),
            script:
              isExtra && savedScript.script ? (
                <VersionCard
                  {...shared}
                  characters={cast}
                  language={extra}
                  script={savedScript.script}
                  version={version}
                />
              ) : (
                <ScriptCard {...shared} characters={cast} savedScript={savedScript} />
              ),
            shots: <StoryboardPanel {...panel} kind="shot" />,
            video: (
              <VideoPanel
                episodeId={episode.id}
                language={spoken}
                onChanged={shared.onChanged}
                saved={shownVideo}
              />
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
          current={step}
          onChange={setStep}
          steps={steps}
        />
      </div>
    </>
  );
};
