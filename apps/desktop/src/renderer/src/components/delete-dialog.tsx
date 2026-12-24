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
  AlertDialogTrigger,
} from "@packages/ui/components/alert-dialog";
import { Button } from "@packages/ui/components/button";

interface DeleteDialogProps {
  description: string;
  name: string;
  /** Returns the problem, or an empty text when it worked. */
  onDelete: () => Promise<string>;
}

export const DeleteDialog = ({ description, name, onDelete }: DeleteDialogProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [problem, setProblem] = useState("");

  const change = (nextIsOpen: boolean): void => {
    setProblem("");
    setIsOpen(nextIsOpen);
  };

  const remove = async (): Promise<void> => {
    const nextProblem = await onDelete();
    setProblem(nextProblem);
    if (!nextProblem) {
      setIsOpen(false);
    }
  };

  return (
    <AlertDialog onOpenChange={change} open={isOpen}>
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
          <AlertDialogDescription>{description}</AlertDialogDescription>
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
