import { DeleteDialog } from "@/components/delete-dialog";
import { RenameDialog } from "@/components/rename-dialog";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { MAX_PROJECT_NAME_LENGTH } from "@packages/core/projects/project-limits";

interface ProjectActionsProps {
  onChanged: () => Promise<void>;
  project: CommandOutput<"projects.rename">;
}

export const ProjectActions = ({ onChanged, project: { id, name } }: ProjectActionsProps) => {
  const rename = async (nextName: string): Promise<string> => {
    const result = await window.storypilot.run("projects.rename", { id, name: nextName });
    await onChanged();
    return problemOf(result);
  };

  const remove = async (): Promise<string> => {
    const result = await window.storypilot.run("projects.delete", { id });
    await onChanged();
    return problemOf(result);
  };

  return (
    <>
      <RenameDialog
        description="Only the name changes."
        label="Name"
        maxLength={MAX_PROJECT_NAME_LENGTH}
        name={name}
        onRename={rename}
        title="Rename project"
      />
      <DeleteDialog description="You cannot undo this." name={name} onDelete={remove} />
    </>
  );
};
