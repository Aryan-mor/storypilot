import type { Peer } from "@packages/protocol/peer";
import { asAccount } from "../tabs/account-url";
import { connectToPage } from "../tabs/connect-to-page";
import { loadTab, reloadTab } from "../tabs/load-tab";
import { pageSetbackSchema, type Setback } from "../tabs/page-setback";
import { isOnSite, openWorkTab, type WorkSite } from "../tabs/work-tab";

interface OrderBase {
  id: string;
  type: string;
}

interface StartBase extends OrderBase {
  /** The Google accounts that may be used. Without any, the one that the site shows is used. */
  accounts?: readonly string[] | undefined;
}

export type JobEnd = "done" | "failed";

interface OpenJob<Start> {
  /** Closes the connection to the page. Nothing that comes later is passed on. */
  end: (result: JobEnd) => void;
  order: Start;
  tabId: number;
}

interface SiteDeskOptions<Order extends OrderBase, Start extends Order & StartBase> {
  /** Returns what to do with each message from the page. */
  follow: (job: OpenJob<Start>) => (rawMessage: unknown) => void;
  isStart: (order: Order) => order is Start;
  isStop: (order: Order) => boolean;
  /** The job ended without a result from the page. */
  onFailed: (id: string, problem: string) => void;
  /** The address inside the site at which the job starts. */
  pathOf: (order: Start) => Promise<string>;
  portName: string;
  site: WorkSite;
  texts: { notOpened: string; tabClosed: string };
}

interface Job<Order, Start> {
  /** How many of the allowed accounts were asked for. */
  accountsTried: number;
  hasReloaded: boolean;
  /** Everything the app sent, so that a page that was loaded again gets it too. */
  orders: Order[];
  path: string;
  port?: chrome.runtime.Port | undefined;
  start: Start;
  stop: AbortController;
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Carries the messages between the app and the page of a site, one job at a time. A page that got
 * stuck before it sent anything is loaded again once.
 */
export const createSiteDesk = <Order extends OrderBase, Start extends Order & StartBase>({
  follow,
  isStart,
  isStop,
  onFailed,
  pathOf,
  portName,
  site,
  texts,
}: SiteDeskOptions<Order, Start>): Peer<Order> => {
  let job: Job<Order, Start> | undefined;
  /** Whether the tab can still show what an earlier job left there. */
  let isStale = true;

  const end = (result: JobEnd): void => {
    if (job) {
      isStale = result === "failed";
      job.stop.abort();
      job.port?.disconnect();
      job = undefined;
    }
  };

  const fail = (failed: Job<Order, Start>, problem: string): void => {
    if (job === failed) {
      onFailed(failed.start.id, problem);
      end("failed");
    }
  };

  /** How the job can go on after a setback. Undefined when every way was tried. */
  const recoveryFor = (
    current: Job<Order, Start>,
    tabId: number,
    setback: Setback,
  ): (() => Promise<void>) | undefined => {
    if (setback === "wrongAccount") {
      const account = current.start.accounts?.[current.accountsTried];
      current.accountsTried += 1;
      const url = account === undefined ? undefined : asAccount(site.origin, current.path, account);
      return url === undefined
        ? undefined
        : () => loadTab(tabId, () => chrome.tabs.update(tabId, { url }));
    }
    if (current.hasReloaded) {
      return undefined;
    }
    current.hasReloaded = true;
    return () => reloadTab(tabId);
  };

  const listen = (current: Job<Order, Start>, port: chrome.runtime.Port, tabId: number): void => {
    const receive = follow({ end, order: current.start, tabId });
    port.onMessage.addListener((rawMessage: unknown) => {
      // The failure that follows a setback comes over a port that the job already left.
      if (job !== current || current.port !== port) {
        return;
      }
      const setback = pageSetbackSchema.safeParse(rawMessage);
      if (!setback.success) {
        receive(rawMessage);
        return;
      }
      const recover = recoveryFor(current, tabId, setback.data.setback);
      if (recover) {
        void retry(current, tabId, recover);
      }
    });
    port.onDisconnect.addListener(() => {
      if (current.port === port) {
        fail(current, texts.tabClosed);
      }
    });
    current.port = port;
    for (const order of current.orders) {
      port.postMessage(order);
    }
  };

  const attach = async (current: Job<Order, Start>, tabId: number): Promise<void> => {
    const port = await connectToPage(tabId, portName, current.stop.signal);
    if (job !== current) {
      port?.disconnect();
      return;
    }
    if (port) {
      listen(current, port, tabId);
      return;
    }
    // Only a page of the site is loaded again, never a sign-in page.
    const tab = await chrome.tabs.get(tabId).catch(() => undefined);
    const recover = isOnSite(tab, site) ? recoveryFor(current, tabId, "stuck") : undefined;
    if (recover) {
      await retry(current, tabId, recover);
    } else {
      fail(current, texts.notOpened);
    }
  };

  const retry = async (
    current: Job<Order, Start>,
    tabId: number,
    recover: () => Promise<void>,
  ): Promise<void> => {
    const oldPort = current.port;
    current.port = undefined;
    oldPort?.disconnect();
    try {
      await recover();
      await attach(current, tabId);
    } catch (error) {
      fail(current, messageOf(error));
    }
  };

  const open = async (current: Job<Order, Start>): Promise<void> => {
    try {
      current.path = await pathOf(current.start);
      await attach(current, await openWorkTab(site, current.path, isStale));
    } catch (error) {
      fail(current, messageOf(error));
    }
  };

  const start = (order: Start): void => {
    end("failed");
    job = {
      accountsTried: 0,
      hasReloaded: false,
      orders: [order],
      path: "",
      start: order,
      stop: new AbortController(),
    };
    void open(job);
  };

  const receive = (order: Order): void => {
    if (isStart(order)) {
      start(order);
    } else if (job?.start.id !== order.id) {
      // It belongs to a job that already ended.
    } else if (isStop(order)) {
      end("failed");
    } else {
      job.orders.push(order);
      job.port?.postMessage(order);
    }
  };

  return {
    closed: () => {
      end("failed");
    },
    receive,
  };
};
