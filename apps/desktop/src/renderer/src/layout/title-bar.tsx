import { SidebarTrigger } from "@packages/ui/components/sidebar";
import iconUrl from "@packages/ui/icon.svg";
import { CommandMenu } from "./command-menu";

export const TitleBar = () => (
  <header className="titlebar flex h-(--titlebar-height) shrink-0 items-center gap-3 select-none">
    <SidebarTrigger />
    <img alt="" className="size-5" draggable={false} src={iconUrl} />
    <span className="text-sm font-semibold tracking-tight">StoryPilot</span>
    <div className="flex flex-1 justify-center">
      <CommandMenu />
    </div>
  </header>
);
