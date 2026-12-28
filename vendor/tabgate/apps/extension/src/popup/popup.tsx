import iconUrl from "../../assets/icon.svg";
import { PairForm } from "./pair-form";
import { useLinkState } from "./use-link-state";

const STATUS = {
  connected: "Connected to the program on this computer.",
  offline: "Paired. Waiting for the program to start.",
  unpaired: "Not paired yet.",
} as const;

export const Popup = () => {
  const state = useLinkState();
  return (
    <main className="w-80 space-y-4 p-5">
      <h1 className="flex items-center gap-2.5 font-semibold">
        <img alt="" className="size-7" src={iconUrl} />
        tabgate
      </h1>
      {state ? <p className="text-sm">{STATUS[state]}</p> : null}
      {state === "unpaired" ? <PairForm /> : null}
    </main>
  );
};
