const TIMEOUT_MS = 60_000;

/** Runs a navigation and waits for the new page, so that the old one cannot answer any more. */
export const loadTab = async (tabId: number, navigate: () => Promise<unknown>): Promise<void> => {
  let hasStarted = false;
  let finish: () => void = () => undefined;
  const loaded = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const watch = (changedId: number, { status }: chrome.tabs.OnUpdatedInfo): void => {
    if (changedId === tabId) {
      hasStarted ||= status === "loading";
      if (hasStarted && status === "complete") {
        finish();
      }
    }
  };
  // A page that never finishes is left to whoever waits for its script.
  const timeout = setTimeout(finish, TIMEOUT_MS);
  chrome.tabs.onUpdated.addListener(watch);
  try {
    await navigate();
    await loaded;
  } finally {
    clearTimeout(timeout);
    chrome.tabs.onUpdated.removeListener(watch);
  }
};

export const reloadTab = (tabId: number): Promise<void> =>
  loadTab(tabId, () => chrome.tabs.reload(tabId));
