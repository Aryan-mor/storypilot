import type { Peer } from "@packages/protocol/peer";
import { connectToPage } from "../tabs/connect-to-page";
import { openWorkTab, type WorkSite } from "../tabs/work-tab";

interface OrderBase {
  id: string;
  type: string;
}

interface OpenJob<Start> {
  /** Closes the connection to the page. Nothing that comes later is passed on. */
  end: () => void;
  order: Start;
  tabId: number;
}

interface SiteDeskOptions<Order extends OrderBase, Start extends Order> {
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

interface Job<Order> {
  id: string;
  /** Orders that came before the page was ready. */
  orders: Order[];
  port?: chrome.runtime.Port;
  stop: AbortController;
}

/** Opens a tab for each job and carries the messages between the app and the page. */
export const createSiteDesk = <Order extends OrderBase, Start extends Order>({
  follow,
  isStart,
  isStop,
  onFailed,
  pathOf,
  portName,
  site,
  texts,
}: SiteDeskOptions<Order, Start>): Peer<Order> => {
  let job: Job<Order> | undefined;

  const end = (): void => {
    job?.stop.abort();
    job?.port?.disconnect();
    job = undefined;
  };

  const fail = (failed: Job<Order>, problem: string): void => {
    if (job === failed) {
      onFailed(failed.id, problem);
      end();
    }
  };

  const listen = (
    current: Job<Order>,
    port: chrome.runtime.Port,
    receive: (rawMessage: unknown) => void,
  ): void => {
    port.onMessage.addListener((rawMessage: unknown) => {
      if (job === current) {
        receive(rawMessage);
      }
    });
    port.onDisconnect.addListener(() => {
      fail(current, texts.tabClosed);
    });
  };

  const open = async (current: Job<Order>, order: Start): Promise<void> => {
    try {
      const tabId = await openWorkTab(site, await pathOf(order));
      const port = await connectToPage(tabId, portName, current.stop.signal);
      if (job !== current) {
        port?.disconnect();
        return;
      }
      if (!port) {
        fail(current, texts.notOpened);
        return;
      }
      listen(current, port, follow({ end, order, tabId }));
      current.port = port;
      for (const waiting of current.orders.splice(0)) {
        port.postMessage(waiting);
      }
    } catch (error) {
      fail(current, error instanceof Error ? error.message : String(error));
    }
  };

  const start = (order: Start): void => {
    end();
    job = { id: order.id, orders: [order], stop: new AbortController() };
    void open(job, order);
  };

  const receive = (order: Order): void => {
    if (isStart(order)) {
      start(order);
    } else if (job?.id !== order.id) {
      // It belongs to a job that already ended.
    } else if (isStop(order)) {
      end();
    } else if (job.port) {
      job.port.postMessage(order);
    } else {
      job.orders.push(order);
    }
  };

  return { closed: end, receive };
};
