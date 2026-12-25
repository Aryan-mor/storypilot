import { ActionMenu } from "@/components/action-menu";
import { DeleteDialog } from "@/components/delete-dialog";
import { ItemList, ItemRow } from "@/components/item-list";
import { problemOf } from "@/lib/command-result";
import { STORIES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { episodeTitle } from "./episode-title";

interface EpisodeListProps {
  episodes: CommandOutput<"episodes.list">;
  onChanged: () => Promise<void>;
  storyId: string;
}

export const EpisodeList = ({ episodes, onChanged, storyId }: EpisodeListProps) => {
  const remove = async (id: string): Promise<string> => {
    const result = await window.storypilot.run("episodes.delete", { id });
    await onChanged();
    return problemOf(result);
  };

  return (
    <ItemList>
      {episodes.map((episode) => {
        const title = episodeTitle(episode);
        return (
          <ItemRow
            actions={
              <ActionMenu
                actions={[
                  {
                    dialog: (control) => (
                      <DeleteDialog
                        control={control}
                        description="You cannot undo this. Its script is deleted too. The other episodes keep their numbers, and the characters and places stay in the library."
                        name={title}
                        onDelete={() => remove(episode.id)}
                      />
                    ),
                    isDestructive: true,
                    label: "Delete",
                  },
                ]}
                name={title}
              />
            }
            detail={episode.idea ?? "Nothing written yet"}
            key={episode.id}
            title={title}
            to={`/${STORIES.slug}/${storyId}/episodes/${episode.id}`}
          />
        );
      })}
    </ItemList>
  );
};
