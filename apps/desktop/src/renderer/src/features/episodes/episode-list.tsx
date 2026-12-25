import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { DeleteDialog } from "@/components/delete-dialog";
import { ProblemText } from "@/components/problem-text";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { Button } from "@packages/ui/components/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@packages/ui/components/card";
import { episodeTitle } from "./episode-title";

interface EpisodeListProps {
  episodes: CommandOutput<"episodes.list">;
  onChanged: () => Promise<void>;
  onCreated: (episodeId: string) => Promise<void>;
  storyId: string;
}

export const EpisodeList = ({ episodes, onChanged, onCreated, storyId }: EpisodeListProps) => {
  const [problem, setProblem] = useState("");

  const create = async (): Promise<void> => {
    const result = await window.storypilot.run("episodes.create", { storyId });
    setProblem(problemOf(result));
    await (result.ok ? onCreated(result.value.id) : onChanged());
  };

  const remove = async (id: string): Promise<string> => {
    const result = await window.storypilot.run("episodes.delete", { id });
    await onChanged();
    return problemOf(result);
  };

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Episodes</CardTitle>
        <CardAction>
          <Button
            onClick={() => {
              void create();
            }}
            size="sm"
          >
            New episode
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ProblemText problem={problem} />
        {episodes.length === 0 ? (
          <p className="text-sm text-muted-foreground">No episodes yet.</p>
        ) : (
          <ul className="divide-y">
            {episodes.map((episode) => (
              <li className="flex items-center gap-1 py-2" key={episode.id}>
                <div className="min-w-0 flex-1">
                  <Link
                    className="block truncate underline-offset-4 hover:underline"
                    params={{ episodeId: episode.id, storyId }}
                    to="/stories/$storyId/episodes/$episodeId"
                  >
                    {episodeTitle(episode)}
                  </Link>
                  <p className="truncate text-sm text-muted-foreground">
                    <bdi>{episode.idea ?? "Nothing written yet"}</bdi>
                  </p>
                </div>
                <DeleteDialog
                  description="You cannot undo this. Its script is deleted too. The other episodes keep their numbers, and the characters stay in the story."
                  name={episodeTitle(episode)}
                  onDelete={() => remove(episode.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
};
