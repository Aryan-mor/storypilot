import iconUrl from "@packages/ui/icon.svg";
import { PairForm } from "./pair-form";
import { useLinkState } from "./use-link-state";

const STATUS = {
  connected: "Connected to StoryPilot.",
  offline: "Paired. Waiting for StoryPilot to open.",
  unpaired: "Not paired with StoryPilot yet.",
} as const;

export const Popup = () => {
  const state = useLinkState();
  return (
    <main className="w-80 space-y-4 p-5">
      <h1 className="flex items-center gap-2.5 font-semibold">
        <img alt="" className="size-7" src={iconUrl} />
        StoryPilot
      </h1>
      {state ? <p className="text-sm">{STATUS[state]}</p> : null}
      {state === "unpaired" ? <PairForm /> : null}
    </main>
  );
};
