import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@packages/ui/components/dialog";
import type { DialogControl } from "./dialog-control";

export interface FormDialogProps {
  /** Gets `finish`, which closes the dialog when the problem is empty and passes the problem on. */
  children: (finish: (problem: string) => string) => ReactNode;
  control: DialogControl;
  description: string;
  title: string;
  trigger?: ReactNode;
}

export const FormDialog = ({
  children,
  control: { isOpen, onOpenChange, ...focus },
  description,
  title,
  trigger,
}: FormDialogProps) => {
  const finish = (problem: string): string => {
    if (!problem) {
      onOpenChange(false);
    }
    return problem;
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={isOpen}>
      {trigger}
      <DialogContent
        className="max-h-[calc(100svh-2rem)] overflow-y-auto"
        onInteractOutside={(event) => {
          // A stray click must not lose what the user typed.
          event.preventDefault();
        }}
        {...focus}
      >
        <DialogHeader>
          <DialogTitle className="pe-6 leading-snug">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children(finish)}
      </DialogContent>
    </Dialog>
  );
};
