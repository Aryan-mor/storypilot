import { useEffect, useState } from "react";
import { ChooseForm } from "@/components/choose-form";
import { ProblemText } from "@/components/problem-text";
import { problemOf } from "@/lib/command-result";
import { ACCOUNTS } from "@/sections";
import type { PostizView, ProjectChannel } from "../../../../shared/publish";
import { PLATFORM_TITLES } from "./post-labels";

interface ProjectChannelsFormProps {
  /** Closes the dialog when the problem is empty. */
  finish: (problem: string) => string;
  projectId: string;
}

/** Chooses where the stories of a project go. */
export const ProjectChannelsForm = ({ finish, projectId }: ProjectChannelsFormProps) => {
  const [loaded, setLoaded] = useState<{ chosen: ProjectChannel[]; postiz: PostizView }>();

  useEffect(() => {
    void Promise.all([
      window.storypilot.publish.readPostiz(),
      window.storypilot.publish.readProjectChannels(projectId),
    ]).then(([postiz, chosen]) => {
      setLoaded({ chosen, postiz });
    });
  }, [projectId]);

  if (!loaded) {
    return <p className="text-sm text-muted-foreground">Asking Postiz.</p>;
  }
  const { chosen, postiz } = loaded;
  if (postiz.problem) {
    return <ProblemText problem={postiz.problem} />;
  }

  const save = async (channelIds: string[]): Promise<string> =>
    finish(problemOf(await window.storypilot.publish.chooseChannels({ channelIds, projectId })));

  return (
    <ChooseForm
      chosenIds={chosen.map(({ channelId }) => channelId)}
      emptyText={
        postiz.isConnected
          ? "Postiz has no Instagram or YouTube channel yet."
          : "Connect Postiz first."
      }
      items={postiz.channels.map(({ id, name, platform }) => ({
        id,
        name: `${name} (${PLATFORM_TITLES[platform]})`,
      }))}
      onSubmit={save}
      source={ACCOUNTS}
    />
  );
};
