const TAB_KEY = "flowTabId";
const GROUP = { collapsed: false, color: "orange", title: "StoryPilot" } as const;

const readOldTab = async (): Promise<chrome.tabs.Tab | undefined> => {
  const stored = await chrome.storage.session.get(TAB_KEY);
  const tabId = stored[TAB_KEY];
  return typeof tabId === "number" ? chrome.tabs.get(tabId).catch(() => undefined) : undefined;
};

const createTab = async (url: string, windowId?: number): Promise<chrome.tabs.Tab> => {
  try {
    return await chrome.tabs.create({ url, ...(windowId === undefined ? {} : { windowId }) });
  } catch {
    // Chrome can run without any window.
    const window = await chrome.windows.create({ url });
    const [tab] = window?.tabs ?? [];
    if (!tab) {
      throw new Error("Chrome could not open a window.");
    }
    return tab;
  }
};

const addToGroup = async (tabId: number, oldTab?: chrome.tabs.Tab): Promise<void> => {
  const isGrouped = oldTab !== undefined && oldTab.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE;
  const groupId = await chrome.tabs.group({
    tabIds: tabId,
    ...(isGrouped ? { groupId: oldTab.groupId } : {}),
  });
  await chrome.tabGroups.update(groupId, GROUP);
};

/** Opens Flow in StoryPilot's own tab group. The tab of the last picture is replaced. */
export const openFlowTab = async (url: string): Promise<number> => {
  const oldTab = await readOldTab();
  const { id } = await createTab(url, oldTab?.windowId);
  if (id === undefined) {
    throw new Error("Chrome could not open a tab.");
  }
  await chrome.storage.session.set({ [TAB_KEY]: id });
  await addToGroup(id, oldTab);
  // Only a tab that still shows Flow has a readable address here.
  if (oldTab?.id !== undefined && oldTab.url !== undefined) {
    await chrome.tabs.remove(oldTab.id);
  }
  return id;
};

/** Brings the tab to the front, because the user has to press a button there. */
export const showTab = async (tabId: number): Promise<void> => {
  const { windowId } = await chrome.tabs
    .update(tabId, { active: true })
    .then((tab) => tab ?? { windowId: undefined });
  if (windowId !== undefined) {
    await chrome.windows.update(windowId, { focused: true });
  }
};
