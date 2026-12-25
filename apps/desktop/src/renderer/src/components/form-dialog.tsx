import { useState, type ReactNode } from "react";
import { Button } from "@packages/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@packages/ui/components/dialog";

interface FormDialogProps {
  buttonText: string;
  /** Gets `finish`, which closes the dialog when the problem is empty and passes the problem on. */
  children: (finish: (problem: string) => string) => ReactNode;
  description: string;
  isDisabled?: boolean | undefined;
  title: string;
  tooltip?: string | undefined;
  variant?: "ghost" | "outline";
}

export const FormDialog = ({
  buttonText,
  children,
  description,
  isDisabled = false,
  title,
  tooltip,
  variant = "ghost",
}: FormDialogProps) => {
  const [isOpen, setIsOpen] = useState(false);

  const finish = (problem: string): string => {
    if (!problem) {
      setIsOpen(false);
    }
    return problem;
  };

  return (
    <Dialog onOpenChange={setIsOpen} open={isOpen}>
      <DialogTrigger asChild>
        <Button disabled={isDisabled} size="sm" title={tooltip} variant={variant}>
          {buttonText}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children(finish)}
      </DialogContent>
    </Dialog>
  );
};
