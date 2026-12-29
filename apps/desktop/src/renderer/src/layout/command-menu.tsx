import { useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@packages/ui/components/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@packages/ui/components/command";
import { useNavGroups } from "./nav-items";

const SHORTCUT_KEY = "k";
const SHORTCUT_LABEL = window.storypilot.platform === "darwin" ? "⌘K" : "Ctrl K";

const useShortcut = (onPress: () => void): void => {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === SHORTCUT_KEY && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        onPress();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onPress]);
};

export const CommandMenu = () => {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const groups = useNavGroups();
  const show = (): void => {
    setOpen(true);
  };
  useShortcut(show);

  const goTo = (path: string): void => {
    setOpen(false);
    void navigate({ to: path });
  };

  return (
    <>
      <Button
        className="h-7 w-72 justify-between px-2.5 font-normal text-muted-foreground"
        onClick={show}
        variant="outline"
      >
        <span className="flex items-center gap-2">
          <Search className="size-3.5" />
          Go to…
        </span>
        <kbd className="font-sans text-xs">{SHORTCUT_LABEL}</kbd>
      </Button>
      <CommandDialog onOpenChange={setOpen} open={open}>
        <CommandInput placeholder="Go to a page…" />
        <CommandList>
          <CommandEmpty>No page with that name.</CommandEmpty>
          {groups.map((group) => (
            <CommandGroup heading={group.title} key={group.title}>
              {group.items.map((item) => (
                <CommandItem
                  key={item.path}
                  // A plugin can have the name of a page, so the path tells them apart.
                  keywords={[item.title]}
                  value={item.path}
                  onSelect={() => {
                    goTo(item.path);
                  }}
                >
                  <item.icon />
                  {item.title}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
    </>
  );
};
