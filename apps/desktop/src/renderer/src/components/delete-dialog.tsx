import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@packages/ui/components/alert-dialog";
import type { DialogControl } from "./dialog-control";
import { ProblemText } from "./problem-text";

interface DeleteDialogProps {
  control: DialogControl;
  description: string;
  name: string;
  /** Returns the problem, or an empty text when it worked. */
  onDelete: () => Promise<string>;
}

export const DeleteDialog = ({
  control: { isOpen, onOpenChange, ...focus },
  description,
  name,
  onDelete,
}: DeleteDialogProps) => {
  const [problem, setProblem] = useState("");

  const change = (nextIsOpen: boolean): void => {
    setProblem("");
    onOpenChange(nextIsOpen);
  };

  const remove = async (): Promise<void> => {
    const nextProblem = await onDelete();
    setProblem(nextProblem);
    if (!nextProblem) {
      onOpenChange(false);
    }
  };

  return (
    <AlertDialog onOpenChange={change} open={isOpen}>
      <AlertDialogContent {...focus}>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Delete <bdi>{name}</bdi>?
          </AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <ProblemText problem={problem} />
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              // Stays open until it is really gone.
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
