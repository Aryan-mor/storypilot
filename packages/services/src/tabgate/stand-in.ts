import { createHash, createHmac } from "node:crypto";
import { once } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { text } from "node:stream/consumers";
import { fromWire, toWireJson } from "./wire";

export const STAND_IN_APP_ID = "9f2c4b7a10d3e856";
export const STAND_IN_KEY = `tg_${STAND_IN_APP_ID}_${"a".repeat(64)}`;

export interface StandInCall {
  body: string;
  headers: IncomingMessage["headers"];
  method: string;
  path: string;
}

/** How the next request goes. */
export interface StandInJob {
  /** The error it ends with. Without one, it ends with the result. */
  error?: { code: string; message: string };
  flowProject?: string;
  geminiChat?: string;
  /** Stays at the last step until it is cancelled. */
  isEndless?: boolean;
  result?: unknown;
  /** The steps as tabgate writes them. */
  steps?: readonly string[];
}

export interface StandInVideo {
  error?: { code: string; message: string };
  path?: string;
  status: "done" | "failed" | "sent";
}

/** A POST whose answer gets lost, after tabgate kept the request or before. */
export type LostPost = "kept" | "lost";

export interface StandIn {
  address: string;
  /** What hello reports. */
  apiVersion: number;
  chrome: "connected" | "offline" | "unpaired";
  /** The person removed the app in tabgate, so its key counts no more. */
  isRemoved: boolean;
  /** What hello says it can do. */
  capabilities: string[];
  /** The person answers the open connection request. */
  answerConnect: (isAllowed: boolean) => void;
  calls: StandInCall[];
  close: () => Promise<void>;
  jobs: StandInJob[];
  /** Each entry closes the connection of one POST of a job without an answer. */
  lostPosts: LostPost[];
  /** Forgets every request, as a restart does. */
  restart: () => void;
  /** The key with which it proves itself. */
  serverKey: string;
  /** What it wrote down about videos, by request id. This outlives a restart. */
  videos: Map<string, StandInVideo>;
  warnings: { id: string; message: string; site: "flow" | "gemini" }[];
}

interface Kept {
  isCancelled: boolean;
  job: StandInJob;
  revision: number;
}

type Handler = (call: StandInCall, response: ServerResponse) => void;

const VIDEOS = "/tabgate/v1/videos/";
const REQUEST_PATH = /^\/tabgate\/v1\/requests\/([\w-]+)(?:\/(\w+))?$/;
const PROJECTS = "/tabgate/v1/projects/";
const CONNECT_SECONDS = 120;

const send = (response: ServerResponse, status: number, value: unknown): void => {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(toWireJson(value));
};

const sendError = (response: ServerResponse, status: number, code: string): void => {
  send(response, status, { error: { code, message: `Stand-in: ${code}` } });
};

const readInput = ({ body }: StandInCall): Record<string, string | undefined> =>
  fromWire(JSON.parse(body || "{}")) as Record<string, string | undefined>;

const statusOf = ({ isCancelled, job, revision }: Kept): string => {
  if (isCancelled) {
    return "cancelled";
  }
  if (job.isEndless || revision <= (job.steps?.length ?? 0)) {
    return "working";
  }
  return job.error ? "failed" : "done";
};

const viewOf = (id: string, kept: Kept) => {
  const { job, revision } = kept;
  const status = statusOf(kept);
  const steps = job.steps ?? [];
  return {
    error: status === "failed" ? job.error : null,
    flowProject: job.flowProject ?? null,
    geminiChat: job.geminiChat ?? null,
    id,
    object: "tabgate.request",
    revision,
    sent: revision > 1,
    status,
    step: steps[Math.min(revision, steps.length) - 1] ?? "in_line",
  };
};

/** The routes that need no key. False when the call is none of them. */
const createOpenRoutes = (read: () => StandIn) => {
  let connecting: { challenge: string; isAllowed?: boolean } | undefined;

  const redeem: Handler = (call, response) => {
    const verifier = readInput(call).verifier ?? "";
    const challenge = createHash("sha256").update(verifier).digest("hex");
    if (challenge !== connecting?.challenge) {
      sendError(response, 403, "forbidden");
    } else if (connecting.isAllowed === undefined) {
      send(response, 202, { status: "waiting" });
    } else if (connecting.isAllowed) {
      read().isRemoved = false;
      const granted = { appId: STAND_IN_APP_ID, key: STAND_IN_KEY, permissions: [] };
      send(response, 200, granted);
    } else {
      sendError(response, 403, "connect_denied");
    }
  };

  const routes = new Map<string, Handler>([
    [
      "GET /tabgate/v1/hello",
      (_call, response) => {
        send(response, 200, {
          apiVersion: read().apiVersion,
          capabilities: read().capabilities,
          chrome: read().chrome,
          name: "tabgate",
          object: "tabgate.hello",
          version: "0.2.0",
        });
      },
    ],
    [
      "POST /tabgate/v1/connect",
      (call, response) => {
        connecting = { challenge: readInput(call).challenge ?? "" };
        const expiresAt = Math.floor(Date.now() / 1000) + CONNECT_SECONDS;
        send(response, 201, { code: "K7QM", expiresAt, id: "connect-1" });
      },
    ],
    ["POST /tabgate/v1/connect/connect-1/redeem", redeem],
    [
      "POST /tabgate/v1/prove",
      (call, response) => {
        if (read().isRemoved) {
          sendError(response, 404, "app_not_found");
          return;
        }
        const proof = createHmac("sha256", read().serverKey)
          .update(`tabgate-server\n${readInput(call).nonce ?? ""}`)
          .digest("hex");
        send(response, 200, { proof });
      },
    ],
  ]);

  return {
    answerConnect: (isAllowed: boolean): void => {
      if (connecting) {
        connecting.isAllowed = isAllowed;
      }
    },
    handle: (call: StandInCall, response: ServerResponse): boolean => {
      const route = routes.get(`${call.method} ${call.path}`);
      route?.(call, response);
      return route !== undefined;
    },
  };
};

/** Jobs and their progress. Each question with `after` moves a job one step on. */
const createRequests = (jobs: StandInJob[], lostPosts: LostPost[]) => {
  const requests = new Map<string, Kept>();

  const start: Handler = (call, response) => {
    const id = String(call.headers["x-tabgate-request-id"]);
    const lost = lostPosts.shift();
    if (lost !== "lost" && !requests.has(id)) {
      requests.set(id, { isCancelled: false, job: jobs.shift() ?? {}, revision: 1 });
    }
    const kept = requests.get(id);
    if (lost || !kept) {
      response.destroy();
      return;
    }
    send(response, 202, viewOf(id, kept));
  };

  const follow: Handler = ({ path }, response) => {
    const url = new URL(path, "http://stand-in");
    const [, id = "", action] = REQUEST_PATH.exec(url.pathname) ?? [];
    const kept = requests.get(id);
    if (!kept) {
      sendError(response, 404, "request_not_found");
      return;
    }
    if (action === "result") {
      send(response, 200, kept.job.result ?? {});
      return;
    }
    if (action === "cancel") {
      kept.isCancelled = true;
    } else if (url.searchParams.has("after")) {
      kept.revision += 1;
    }
    // A little later, so that a request that never ends does not spin.
    setTimeout(() => {
      send(response, 200, viewOf(id, kept));
    }, 5);
  };

  return {
    follow,
    restart: (): void => {
      requests.clear();
    },
    start,
  };
};

/** A small tabgate for tests, on a port that the system picks. */
export const startStandIn = async (): Promise<StandIn> => {
  const jobs: StandInJob[] = [];
  const lostPosts: LostPost[] = [];
  const calls: StandInCall[] = [];
  const requests = createRequests(jobs, lostPosts);
  const open = createOpenRoutes(() => standIn);

  const status = () => ({
    accounts: [],
    app: { id: STAND_IN_APP_ID, name: "StoryPilot", permissions: [] },
    chrome: standIn.chrome,
    limits: { chatPrompt: 31_000, fileBytes: 1024, prompt: 10_000, references: 5 },
    line: { running: 0, waiting: 0 },
    models: { chat: "gemini-web", picture: "flow-image" },
    object: "tabgate.status",
    warnings: standIn.warnings,
  });

  const keyed: Handler = (call, response) => {
    const { method, path } = call;
    if (standIn.isRemoved || call.headers.authorization !== `Bearer ${STAND_IN_KEY}`) {
      sendError(response, 401, "invalid_api_key");
    } else if (path === "/tabgate/v1/status") {
      send(response, 200, status());
    } else if (method === "DELETE" && path === "/tabgate/v1/connection") {
      send(response, 200, { deleted: true, object: "tabgate.connection" });
    } else if (path.startsWith(VIDEOS)) {
      const id = path.slice(VIDEOS.length);
      const kept = standIn.videos.get(id);
      if (kept) {
        const { error = null, path: file = null, status } = kept;
        send(response, 200, { error, id, object: "tabgate.video", path: file, status });
      } else {
        sendError(response, 404, "not_found");
      }
    } else if (method === "PUT" && path.startsWith(PROJECTS)) {
      const flowProject = readInput(call).flowProject ?? null;
      const name = path.slice(PROJECTS.length);
      send(response, 200, { flowProject, name, object: "tabgate.project" });
    } else if (path.startsWith("/v1/")) {
      requests.start(call, response);
    } else {
      requests.follow(call, response);
    }
  };

  const server = createServer((request, response) => {
    void text(request).then((body) => {
      const { headers, method = "", url: path = "" } = request;
      const call = { body, headers, method, path };
      calls.push(call);
      if (!open.handle(call, response)) {
        keyed(call, response);
      }
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const bound = server.address();
  const port = typeof bound === "object" && bound ? bound.port : 0;

  const standIn: StandIn = {
    address: `http://127.0.0.1:${String(port)}`,
    answerConnect: open.answerConnect,
    apiVersion: 1,
    calls,
    capabilities: ["connect"],
    chrome: "connected",
    close: async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
    isRemoved: false,
    jobs,
    lostPosts,
    restart: requests.restart,
    serverKey: STAND_IN_KEY,
    videos: new Map(),
    warnings: [],
  };
  return standIn;
};
