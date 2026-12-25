import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { BackLink } from "@/components/back-link";
import { CharacterCard } from "@/features/characters/character-card";
import { CharacterForm } from "@/features/characters/character-form";
import { useChatState } from "@/features/chat/use-chat-state";
import { usePictureState } from "@/features/pictures/use-picture-state";
import { ScriptCard } from "@/features/scripts/script-card";
import { StoryboardPanel } from "@/features/storyboard/storyboard-panel";
import { useQueueState } from "@/features/storyboard/use-queue-state";
import { PageHeader } from "@/layout/page-header";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { Card, CardContent, CardHeader, CardTitle } from "@packages/ui/components/card";
import type { ChatState } from "../../../../shared/chat";
import type { PictureState } from "../../../../shared/pictures";
import type { QueueState } from "../../../../shared/storyboard";
import { EpisodeStatus } from "./episode-status";
import { episodeSteps } from "./episode-steps";
import { EpisodeTabs } from "./episode-tabs";
import { episodeTitle } from "./episode-title";

interface EpisodePageProps {
  characters: CommandOutput<"characters.list">;
  episode: CommandOutput<"episodes.create">;
  savedChatState: ChatState;
  savedPictureState: PictureState;
  savedQueueState: QueueState;
  savedScript: CommandOutput<"scripts.get">;
  savedStoryboard: CommandOutput<"storyboard.get">;
  story: CommandOutput<"stories.rename">;
}

export const EpisodePage = ({
  characters,
  episode,
  savedChatState,
  savedPictureState,
  savedQueueState,
  savedScript,
  savedStoryboard,
  story,
}: EpisodePageProps) => {
  const router = useRouter();
  const reload = (): Promise<void> => router.invalidate();
  const picture = usePictureState(savedPictureState);
  const chat = useChatState(savedChatState);
  const queue = useQueueState(savedQueueState);
  // Chrome does one job at a time.
  const isBusy =
    picture.state === "working" || chat.state === "working" || queue.state === "drawing";
  const steps = episodeSteps({
    characters,
    script: savedScript.script,
    storyboard: savedStoryboard,
  });
  const storyboard = {
    episodeId: episode.id,
    isBusy,
    onChanged: reload,
    queue,
    storyboard: savedStoryboard,
  };

  useEffect(() => {
    if (picture.state === "done") {
      void router.invalidate();
    }
  }, [picture, router]);

  // Each step of the queue or of a message can save something, also a step that then fails.
  useEffect(() => {
    void router.invalidate();
  }, [chat, queue, router]);

  return (
    <>
      <BackLink to={`/stories/${story.id}`}>
        <bdi>{story.title}</bdi>
      </BackLink>
      <PageHeader
        summary="Characters come first, then the script, then a picture of each place and shot. You approve every step."
        title={episodeTitle(episode)}
      />
      <div className="max-w-4xl space-y-6">
        <EpisodeStatus chat={chat} episodeId={episode.id} picture={picture} queue={queue} />
        <EpisodeTabs
          contents={{
            characters: (
              <div className="space-y-6">
                <p className="text-sm text-muted-foreground">
                  All episodes of the story share these characters.
                </p>
                {characters.map((character) => (
                  <CharacterCard
                    character={character}
                    isBusy={isBusy}
                    key={character.id}
                    onChanged={reload}
                  />
                ))}
                <Card className="max-w-xl">
                  <CardHeader>
                    <CardTitle>New character</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CharacterForm
                      onSubmit={async (text) => {
                        const result = await window.storypilot.run("characters.create", {
                          ...text,
                          storyId: story.id,
                        });
                        await reload();
                        return problemOf(result);
                      }}
                      submitText="Add character"
                    />
                  </CardContent>
                </Card>
              </div>
            ),
            places: <StoryboardPanel {...storyboard} kind="place" />,
            script: (
              <ScriptCard
                characters={characters}
                episodeId={episode.id}
                isBusy={isBusy}
                onChanged={reload}
                savedScript={savedScript}
              />
            ),
            shots: <StoryboardPanel {...storyboard} kind="shot" />,
          }}
          steps={steps}
        />
      </div>
    </>
  );
};
