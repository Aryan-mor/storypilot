import { Ellipsis } from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";
import { Button } from "@packages/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@packages/ui/components/dropdown-menu";
import type { DialogControl } from "./dialog-control";

export interface MenuAction {
  /** The dialog that the action opens. It is drawn outside the menu, which unmounts on closing. */
  dialog: (control: DialogControl) => ReactNode;
  isDestructive?: boolean;
  isDisabled?: boolean;
  label: string;
}

/** An action that is done at once, without a dialog. */
export interface RunAction {
  isDestructive?: boolean;
  isDisabled?: boolean;
  label: string;
  run: () => void;
}

interface ActionMenuProps {
  actions: readonly (MenuAction | RunAction)[];
  /** The item that the actions belong to. */
  name: string;
}

/** Everything the user can do with one item, behind one small button. */
export const ActionMenu = ({ actions, name }: ActionMenuProps) => {
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const [openLabel, setOpenLabel] = useState<string>();

  const returnFocus = (event: Event): void => {
    event.preventDefault();
    trigger?.focus();
  };

  const controlOf = (label: string): DialogControl => ({
    isOpen: label === openLabel,
    onCloseAutoFocus: returnFocus,
    onOpenChange: (isOpen) => {
      setOpenLabel(isOpen ? label : undefined);
    },
  });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={`Actions for ${name}`}
            className="size-8 text-muted-foreground data-[state=open]:bg-accent"
            ref={setTrigger}
            size="icon"
            variant="ghost"
          >
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          onCloseAutoFocus={(event) => {
            // The dialog that just opened has the focus.
            if (openLabel !== undefined) {
              event.preventDefault();
            }
          }}
        >
          {actions.map((action) => {
            const { isDestructive = false, isDisabled = false, label } = action;
            return (
              <DropdownMenuItem
                disabled={isDisabled}
                key={label}
                onSelect={() => {
                  if ("run" in action) {
                    action.run();
                  } else {
                    setOpenLabel(label);
                  }
                }}
                variant={isDestructive ? "destructive" : "default"}
              >
                {label}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      {actions.map((action) =>
        "dialog" in action ? (
          <Fragment key={action.label}>{action.dialog(controlOf(action.label))}</Fragment>
        ) : null,
      )}
    </>
  );
};
