import { useState } from "react";
import { Button } from "@packages/ui/components/button";
import { DialogTrigger } from "@packages/ui/components/dialog";
import { FormDialog, type FormDialogProps } from "./form-dialog";

interface FormDialogButtonProps extends Omit<FormDialogProps, "control" | "trigger"> {
  buttonText: string;
  isDisabled?: boolean;
  variant?: "default" | "ghost" | "outline";
}

/** A button that opens a form in a dialog. */
export const FormDialogButton = ({
  buttonText,
  isDisabled = false,
  variant = "default",
  ...dialog
}: FormDialogButtonProps) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <FormDialog
      {...dialog}
      control={{ isOpen, onOpenChange: setIsOpen }}
      trigger={
        <DialogTrigger asChild>
          <Button disabled={isDisabled} size="sm" variant={variant}>
            {buttonText}
          </Button>
        </DialogTrigger>
      }
    />
  );
};
