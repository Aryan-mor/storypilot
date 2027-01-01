import { ConfirmForm } from "@/components/confirm-form";
import { FormDialogButton } from "@/components/form-dialog-button";

interface SpendButtonProps {
  buttonText: string;
  isDisabled?: boolean;
  /** Returns the problem, or an empty text when it worked. */
  onConfirm: () => Promise<string>;
  title: string;
  variant?: "default" | "outline";
}

/** What costs credits of Flow starts only after a yes in a dialog. */
export const SpendButton = ({
  buttonText,
  isDisabled = false,
  onConfirm,
  title,
  variant = "outline",
}: SpendButtonProps) => (
  <FormDialogButton
    buttonText={buttonText}
    description="Every clip costs credits of your Google Flow account. They cannot be given back."
    isDisabled={isDisabled}
    title={title}
    variant={variant}
  >
    {(finish) => (
      <ConfirmForm buttonText="Spend credits" onSubmit={async () => finish(await onConfirm())} />
    )}
  </FormDialogButton>
);
