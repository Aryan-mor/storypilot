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
  show: (text: string) => void;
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
  // Closed, so that the site's own code and styles cannot reach it.
  host.attachShadow({ mode: "closed" }).append(style, box);
  document.body.append(host);
  return {
    remove: () => {
      host.remove();
    },
    show: (message) => {
      text.textContent = message;
    },
  };
};
