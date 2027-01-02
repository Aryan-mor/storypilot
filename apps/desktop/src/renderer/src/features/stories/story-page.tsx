import { useRouter } from "@tanstack/react-router";
import { Film, Plus } from "lucide-react";
import { useState } from "react";
import { BackLink } from "@/components/back-link";
import { EmptyState } from "@/components/empty-state";
import { FormDialogButton } from "@/components/form-dialog-button";
import { ProblemText } from "@/components/problem-text";
import { EpisodeList } from "@/features/episodes/episode-list";
import { FollowSpeakerForm } from "@/features/stories/follow-speaker-form";
import { StoryLengthForm } from "@/features/stories/story-length-form";
import { StorySpeechForm } from "@/features/takes/story-speech-form";
import { useWorldName } from "@/features/worlds/use-worlds";
import { PageHeader } from "@/layout/page-header";
import { problemOf } from "@/lib/command-result";
import { STORIES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { TEXT_LENGTHS } from "@packages/core/scripts/script-limits";
import { languageName } from "@packages/db/episodes/languages";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import { StoryLanguagesForm } from "./story-languages-form";

interface StoryPageProps {
  episodes: CommandOutput<"episodes.list">;
  followTexts: CommandOutput<"stories.getFollowTexts">;
  speech: CommandOutput<"stories.getSpeech">;
  story: CommandOutput<"stories.list">[number];
}

const FollowTextsForm = ({
  followTexts,
  onChanged,
  onProblem,
  storyId,
}: {
  followTexts: CommandOutput<"stories.getFollowTexts">;
  onChanged: () => Promise<void>;
  onProblem: (problem: string) => void;
  storyId: string;
}) => {
  const [en, setEn] = useState(followTexts.en);
  const [fa, setFa] = useState(followTexts.fa);

  const save = async (language: "en" | "fa", text: string): Promise<void> => {
    onProblem(
      problemOf(
        await window.storypilot.run("stories.setFollowText", {
          language,
          storyId,
          text: text.trim(),
        }),
      ),
    );
    await onChanged();
  };

  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium">Follow invite</h2>
      <p className="text-sm text-muted-foreground">
        Spoken and shown after the closing teaser of a to-be-continued episode.
      </p>
      <Input
        dir="auto"
        maxLength={TEXT_LENGTHS.follow}
        onChange={(event) => {
          setFa(event.target.value);
        }}
        value={fa}
      />
      <Button
        disabled={fa.trim() === "" || fa.trim() === followTexts.fa}
        onClick={() => {
          void save("fa", fa);
        }}
        size="sm"
        type="button"
      >
        Save Persian invite
      </Button>
      <Input
        maxLength={TEXT_LENGTHS.follow}
        onChange={(event) => {
          setEn(event.target.value);
        }}
        value={en}
      />
      <Button
        disabled={en.trim() === "" || en.trim() === followTexts.en}
        onClick={() => {
          void save("en", en);
        }}
        size="sm"
        type="button"
      >
        Save English invite
      </Button>
    </section>
  );
};

export const StoryPage = ({ episodes, followTexts, speech, story }: StoryPageProps) => {
  const worldName = useWorldName();
  const router = useRouter();
  const [problem, setProblem] = useState("");
  const reload = (): Promise<void> => router.invalidate();
  const isEmpty = episodes.length === 0;

  const create = async (): Promise<void> => {
    const result = await window.storypilot.run("episodes.create", { storyId: story.id });
    setProblem(problemOf(result));
    await (result.ok
      ? router.navigate({
          params: { episodeId: result.value.id, storyId: story.id },
          to: "/stories/$storyId/episodes/$episodeId",
        })
      : reload());
  };

  const newEpisode = (
    <Button
      onClick={() => {
        void create();
      }}
      size="sm"
    >
      <Plus />
      New episode
    </Button>
  );

  return (
    <>
      <BackLink to={`/${STORIES.slug}`}>All stories</BackLink>
      <PageHeader
        action={isEmpty ? null : newEpisode}
        summary={`World: ${worldName(story.world)}. Languages: ${story.languages.map((language) => languageName(language)).join(", ")}. Original: ${story.originalLanguage === null ? "not chosen yet" : languageName(story.originalLanguage)}. Episodes aim for ${String(story.minSeconds)} to ${String(story.maxSeconds)} seconds, counting the end card in the maximum. Each episode has its own characters, script and pictures. A new one starts with the characters of the last one.`}
        title={story.title}
      />
      <div className="space-y-4">
        <FormDialogButton
          buttonText="Languages"
          description="Add a language, or remove one that has no work yet."
          title="Story languages"
          variant="outline"
        >
          {(finish) => (
            <StoryLanguagesForm
              finish={finish}
              hasScript={story.hasScript}
              onChanged={reload}
              story={story}
            />
          )}
        </FormDialogButton>
        <ProblemText problem={problem} />
        <StoryLengthForm
          key={`${String(story.minSeconds)}-${String(story.maxSeconds)}`}
          onChanged={reload}
          story={story}
        />
        <StorySpeechForm onChanged={reload} speech={speech} storyId={story.id} />
        <FollowSpeakerForm
          followSpeaker={story.followSpeaker}
          onChanged={reload}
          storyId={story.id}
        />
        <FollowTextsForm
          followTexts={followTexts}
          key={`${followTexts.en}-${followTexts.fa}`}
          onChanged={reload}
          onProblem={setProblem}
          storyId={story.id}
        />
        {isEmpty ? (
          <EmptyState action={newEpisode} icon={Film}>
            No episodes yet.
          </EmptyState>
        ) : (
          <EpisodeList episodes={episodes} onChanged={reload} storyId={story.id} />
        )}
      </div>
    </>
  );
};
