import { toSitePath } from "../page/site-path";
import { keepAccount } from "./account-url";
import { loadTab, reloadTab } from "./load-tab";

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

export const isOnSite = (tab: chrome.tabs.Tab | undefined, { origin }: WorkSite): boolean =>
  tab?.url?.startsWith(`${origin}/`) === true;

/** A tab of this site from before the extension was reloaded. The user's own tabs are left alone. */
const findGroupTab = async (
  { origin }: WorkSite,
  groupId: number,
): Promise<chrome.tabs.Tab | undefined> => {
  const [tab] = await chrome.tabs.query({ groupId, url: `${origin}/*` });
  return tab;
};

const openNewTab = async (url: string, groupId?: number, windowId?: number): Promise<number> => {
  const { id } = await createTab(url, windowId);
  if (id === undefined) {
    throw new Error("Chrome could not open a tab.");
  }
  await addToGroup(id, groupId);
  return id;
};

const showPath = async (
  tabId: number,
  { discarded, url = "" }: chrome.tabs.Tab,
  path: string,
  isStale: boolean,
): Promise<void> => {
  // A hidden tab runs slower, so the tab comes to the front of its window, as a new one did.
  await chrome.tabs.update(tabId, { active: true });
  if (toSitePath(new URL(url).pathname) !== path) {
    await loadTab(tabId, () => chrome.tabs.update(tabId, { url: keepAccount(url, path) }));
  } else if (isStale || discarded) {
    await reloadTab(tabId);
  }
};

/**
 * Shows a page in StoryPilot's own tab of this site, and opens one only when there is none.
 * A stale tab is loaded again, because it still shows what a failed job left.
 */
export const openWorkTab = async (
  site: WorkSite,
  path: string,
  isStale: boolean,
): Promise<number> => {
  const [oldTab, group] = await Promise.all([readOldTab(site), findGroup()]);
  const known = isOnSite(oldTab, site) ? oldTab : undefined;
  const tab = known ?? (group && (await findGroupTab(site, group.id)));
  let tabId = tab?.id;
  if (tab === undefined || tabId === undefined) {
    tabId = await openNewTab(`${site.origin}${path}`, group?.id, group?.windowId);
  } else {
    // The script in a tab from before a reload of the extension can no longer answer.
    await showPath(tabId, tab, path, isStale || known === undefined);
  }
  await chrome.storage.session.set({ [site.key]: tabId });
  return tabId;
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
