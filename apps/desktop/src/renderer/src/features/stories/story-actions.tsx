import { ActionMenu } from "@/components/action-menu";
import { DeleteDialog } from "@/components/delete-dialog";
import { RenameDialog } from "@/components/rename-dialog";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { MAX_STORY_TITLE_LENGTH } from "@packages/core/stories/story-limits";

interface StoryActionsProps {
  onChanged: () => Promise<void>;
  story: CommandOutput<"stories.rename">;
}

export const StoryActions = ({ onChanged, story: { id, title } }: StoryActionsProps) => {
  const rename = async (nextTitle: string): Promise<string> => {
    const result = await window.storypilot.run("stories.rename", { id, title: nextTitle });
    await onChanged();
    return problemOf(result);
  };

  const remove = async (): Promise<string> => {
    const result = await window.storypilot.run("stories.delete", { id });
    await onChanged();
    return problemOf(result);
  };

  return (
    <ActionMenu
      actions={[
        {
          dialog: (control) => (
            <RenameDialog
              control={control}
              description="Only the title changes."
              label="Title"
              maxLength={MAX_STORY_TITLE_LENGTH}
              name={title}
              onRename={rename}
              title="Rename story"
            />
          ),
          label: "Rename",
        },
        {
          dialog: (control) => (
            <DeleteDialog
              control={control}
              description="You cannot undo this. Its episodes and their scripts are deleted too. Its characters and places stay in the library, but looks that only this story uses are deleted. Its project in Google Flow and its chat in Gemini are kept."
              name={title}
              onDelete={remove}
            />
          ),
          isDestructive: true,
          label: "Delete",
        },
      ]}
      name={title}
    />
  );
};
