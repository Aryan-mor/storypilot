import { useState } from "react";
import { Button } from "@packages/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@packages/ui/components/dialog";
import { NameForm } from "./name-form";

interface RenameDialogProps {
  description: string;
  label: string;
  maxLength: number;
  name: string;
  /** Returns the problem, or an empty text when it worked. */
  onRename: (name: string) => Promise<string>;
  title: string;
}

export const RenameDialog = ({
  description,
  label,
  maxLength,
  name,
  onRename,
  title,
}: RenameDialogProps) => {
  const [isOpen, setIsOpen] = useState(false);

  const rename = async (nextName: string): Promise<string> => {
    const problem = await onRename(nextName);
    if (!problem) {
      setIsOpen(false);
    }
    return problem;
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
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <NameForm
          firstName={name}
          label={label}
          maxLength={maxLength}
          onSubmit={rename}
          submitText="Rename"
        />
      </DialogContent>
    </Dialog>
  );
};
