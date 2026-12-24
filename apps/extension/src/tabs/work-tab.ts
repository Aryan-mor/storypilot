const GROUP = { collapsed: false, color: "orange", title: "StoryPilot" } as const;

export interface WorkSite {
  /** Remembers the tab of this site until Chrome closes. */
  key: string;
  origin: string;
}

const readOldTab = async ({ key }: WorkSite): Promise<chrome.tabs.Tab | undefined> => {
  const stored = await chrome.storage.session.get(key);
  const tabId = stored[key];
  return typeof tabId === "number" ? chrome.tabs.get(tabId).catch(() => undefined) : undefined;
};

/** All sites share one group. It is found by its title, because a reloaded extension forgets it. */
const findGroup = async (): Promise<chrome.tabGroups.TabGroup | undefined> => {
  const { color, title } = GROUP;
  const [group] = await chrome.tabGroups.query({ color, title });
  return group;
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

const addToGroup = async (tabId: number, groupId?: number): Promise<void> => {
  const newGroupId = await chrome.tabs.group({
    tabIds: tabId,
    ...(groupId === undefined ? {} : { groupId }),
  });
  await chrome.tabGroups.update(newGroupId, GROUP);
};

/** Opens a page in StoryPilot's own tab group. The tab of the last job on this site is replaced. */
export const openWorkTab = async (site: WorkSite, path: string): Promise<number> => {
  const [oldTab, group] = await Promise.all([readOldTab(site), findGroup()]);
  const { id } = await createTab(`${site.origin}${path}`, group?.windowId);
  if (id === undefined) {
    throw new Error("Chrome could not open a tab.");
  }
  await chrome.storage.session.set({ [site.key]: id });
  await addToGroup(id, group?.id);
  // The user may have gone somewhere else in it.
  if (oldTab?.id !== undefined && oldTab.url?.startsWith(`${site.origin}/`)) {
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
