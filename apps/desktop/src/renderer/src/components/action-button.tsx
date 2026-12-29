import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@packages/ui/components/button";
import type { MenuAction } from "./action-menu";

interface ActionButtonProps {
  action: MenuAction;
  icon: LucideIcon;
  variant?: "default" | "ghost" | "outline";
}

/** An action that is important enough to be seen, outside of a "⋯" menu. */
export const ActionButton = ({
  action: { dialog, isDisabled = false, label },
  icon,
  variant = "outline",
}: ActionButtonProps) => {
  const Icon = icon;
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        disabled={isDisabled}
        onClick={() => {
          setIsOpen(true);
        }}
        ref={setButton}
        size="sm"
        variant={variant}
      >
        <Icon />
        {label}
      </Button>
      {dialog({
        isOpen,
        onCloseAutoFocus: (event) => {
          event.preventDefault();
          button?.focus();
        },
        onOpenChange: setIsOpen,
      })}
    </>
  );
};
