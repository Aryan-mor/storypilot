import type { PictureStep } from "@packages/protocol/picture-options";

const TEXT = {
  making: "Flow is making the picture. Leave this tab open.",
  opening: "StoryPilot is opening its project.",
  preparing: "StoryPilot is preparing the picture. Please do not type here.",
  saving: "StoryPilot is saving the picture.",
  waitingForPress: "StoryPilot could not press the arrow button. Please press it yourself.",
  waitingForRetry:
    "No picture came, and StoryPilot could not press Retry. Press Retry on it, or Stop.",
} as const satisfies Record<PictureStep, string>;

const STYLE = `
  div { align-items: center; background: #fff; border-radius: 12px; box-shadow: 0 4px 24px #0006;
    color: #1c1917; display: flex; font: 500 14px/1.4 system-ui, sans-serif; gap: 16px; left: 50%;
    padding: 10px 10px 10px 18px; position: fixed; top: 72px; transform: translateX(-50%);
    z-index: 2147483647; }
  button { background: #1c1917; border: 0; border-radius: 8px; color: #fff; cursor: pointer;
    font: inherit; padding: 6px 14px; }
  button:focus-visible { outline: 3px solid #f97316; outline-offset: 2px; }
`;

interface Banner {
  remove: () => void;
  show: (step: PictureStep) => void;
}

/** Shows that StoryPilot works in this tab, and lets the user stop it. */
export const openBanner = (onStop: () => void): Banner => {
  const host = document.createElement("storypilot-banner");
  const style = document.createElement("style");
  style.textContent = STYLE;
  const text = document.createElement("span");
  text.role = "status";
  const stop = document.createElement("button");
  stop.textContent = "Stop";
  stop.addEventListener("click", onStop);
  const box = document.createElement("div");
  box.append(text, stop);
  // Closed, so that Flow's own code and styles cannot reach it.
  host.attachShadow({ mode: "closed" }).append(style, box);
  document.body.append(host);
  return {
    remove: () => {
      host.remove();
    },
    show: (step) => {
      text.textContent = TEXT[step];
    },
  };
};
