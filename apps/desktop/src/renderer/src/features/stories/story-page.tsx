import { Link, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { CharacterCard } from "@/features/characters/character-card";
import { CharacterForm } from "@/features/characters/character-form";
import { useChatState } from "@/features/chat/use-chat-state";
import { PictureProgress } from "@/features/pictures/picture-progress";
import { usePictureState } from "@/features/pictures/use-picture-state";
import { ScriptCard } from "@/features/scripts/script-card";
import { PageHeader } from "@/layout/page-header";
import { problemOf } from "@/lib/command-result";
import { STORIES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { Card, CardContent, CardHeader, CardTitle } from "@packages/ui/components/card";
import type { ChatState } from "../../../../shared/chat";
import type { PictureState } from "../../../../shared/pictures";

interface StoryPageProps {
  characters: CommandOutput<"characters.list">;
  savedChatState: ChatState;
  savedPictureState: PictureState;
  savedScript: CommandOutput<"scripts.get">;
  story: CommandOutput<"stories.rename">;
}

export const StoryPage = ({
  characters,
  savedChatState,
  savedPictureState,
  savedScript,
  story,
}: StoryPageProps) => {
  const router = useRouter();
  const reload = (): Promise<void> => router.invalidate();
  const picture = usePictureState(savedPictureState);
  const chat = useChatState(savedChatState);
  const isDrawing = picture.state === "working";
  // Chrome does one job at a time.
  const isBusy = isDrawing || chat.state === "working";

  useEffect(() => {
    if (picture.state === "done" || chat.state === "done") {
      void router.invalidate();
    }
  }, [chat, picture, router]);

  return (
    <>
      <Link
        className="mb-4 inline-block text-sm text-muted-foreground underline-offset-4 hover:underline"
        to={`/${STORIES.slug}`}
      >
        All stories
      </Link>
      <PageHeader
        summary="Each character gets an identity sheet, then an outfit sheet drawn from it. The script tells the story with these characters. You approve both."
        title={story.title}
      />
      <div className="max-w-4xl space-y-6">
        {isDrawing || picture.state === "failed" ? (
          <Card>
            <CardHeader>
              <CardTitle>Google Flow</CardTitle>
            </CardHeader>
            <CardContent>
              <PictureProgress state={picture} />
            </CardContent>
          </Card>
        ) : null}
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
        <ScriptCard
          characters={characters}
          chat={chat}
          isBusy={isBusy}
          onChanged={reload}
          savedScript={savedScript}
          storyId={story.id}
        />
      </div>
    </>
  );
};
