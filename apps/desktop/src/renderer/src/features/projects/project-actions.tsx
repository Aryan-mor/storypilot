import { useState } from "react";
import type { CommandOutput } from "@packages/core/commands";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@packages/ui/components/alert-dialog";
import { Button } from "@packages/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@packages/ui/components/dialog";
import { ProjectNameForm } from "./project-name-form";

interface ProjectActionProps {
  onChanged: () => Promise<void>;
  project: CommandOutput<"projects.rename">;
}

export const RenameProject = ({ onChanged, project: { id, name } }: ProjectActionProps) => {
  const [isOpen, setIsOpen] = useState(false);

  const rename = async (nextName: string): Promise<string> => {
    const result = await window.storypilot.run("projects.rename", { id, name: nextName });
    if (!result.ok) {
      return result.problem;
    }
    await onChanged();
    setIsOpen(false);
    return "";
  };

  return (
    <Dialog onOpenChange={setIsOpen} open={isOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          Rename
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename project</DialogTitle>
          <DialogDescription>Only the name changes.</DialogDescription>
        </DialogHeader>
        <ProjectNameForm firstName={name} label="Name" onSubmit={rename} submitText="Rename" />
      </DialogContent>
    </Dialog>
  );
};

export const DeleteProject = ({ onChanged, project: { id, name } }: ProjectActionProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [problem, setProblem] = useState("");

  const remove = async (): Promise<void> => {
    const result = await window.storypilot.run("projects.delete", { id });
    if (!result.ok) {
      setProblem(result.problem);
      return;
    }
    setIsOpen(false);
    await onChanged();
  };

  return (
    <AlertDialog onOpenChange={setIsOpen} open={isOpen}>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="ghost">
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Delete <bdi>{name}</bdi>?
          </AlertDialogTitle>
          <AlertDialogDescription>You cannot undo this.</AlertDialogDescription>
        </AlertDialogHeader>
        {problem ? (
          <p className="text-sm text-destructive" role="alert">
            {problem}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              // Stays open until the project is really gone.
              event.preventDefault();
              void remove();
            }}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
