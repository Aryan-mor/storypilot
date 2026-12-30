import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

/**
 * A stand-in for Postiz on this computer, for tests and for trying the app. It answers like
 * Postiz v1.47.0: a list of posts has their settings, but not their files.
 */
export interface FakePost {
  error: null | string;
  id: string;
  integration: { id: string };
  publishDate: string;
  releaseURL: null | string;
  settings: string;
  state: "DRAFT" | "ERROR" | "PUBLISHED" | "QUEUE";
}

/** How the next post request fails: before or after Postiz saved the post, or with a refusal. */
export type Failure = "after" | "before" | "refused";

export interface FakePostiz {
  address: string;
  channels: { disabled: boolean; id: string; identifier: string; name: string }[];
  close: () => Promise<void>;
  /** Each request that creates a post fails with the next of these, if any. */
  failures: (Failure | undefined)[];
  posts: FakePost[];
  /** Bodies of the requests that created a post or tried to. */
  requests: unknown[];
  /** Postiz refuses to upload a picture on its own, the way some real setups do. */
  refusesPictures: boolean;
  uploadBase: string;
  uploads: number;
}

export const FAKE_KEY = "fake-key";

const readBody = async (request: IncomingMessage): Promise<string> => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
};

const reply = (response: ServerResponse, status: number, body: unknown): void => {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
};

interface Request {
  date: string;
  posts: { integration: { id: string }; settings: object }[];
}

const create = (fake: FakePostiz, body: string, response: ServerResponse): void => {
  const request = JSON.parse(body) as Request;
  fake.requests.push(request);
  const failure = fake.failures.shift();
  if (failure === "refused") {
    reply(response, 400, { msg: "Please fix your settings" });
    return;
  }
  if (failure === "before") {
    response.destroy();
    return;
  }
  const created = request.posts.map((post) => ({
    error: null,
    id: randomUUID(),
    integration: post.integration,
    publishDate: request.date,
    releaseURL: null,
    settings: JSON.stringify(post.settings),
    state: "QUEUE" as const,
  }));
  fake.posts.push(...created);
  if (failure === "after") {
    response.destroy();
    return;
  }
  reply(
    response,
    201,
    created.map(({ id, integration }) => ({ integration: integration.id, postId: id })),
  );
};

const answer = async (
  fake: FakePostiz,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> => {
  const url = new URL(request.url ?? "/", fake.address);
  const route = url.pathname.replace("/api/public/v1", "");
  const body = await readBody(request);
  if (request.headers.authorization !== FAKE_KEY) {
    reply(response, 401, { msg: "Invalid API key" });
    return;
  }
  if (route === "/integrations") {
    reply(response, 200, fake.channels);
  } else if (route === "/upload") {
    const name = /filename="[^"]*\.(\w+)"/u.exec(body)?.[1] ?? "mp4";
    if (name !== "mp4" && fake.refusesPictures) {
      reply(response, 400, { msg: "This instance does not accept a picture on its own" });
      return;
    }
    fake.uploads += 1;
    const id = randomUUID();
    reply(response, 201, { id, path: `${fake.uploadBase}/${id}.${name}` });
  } else if (route.startsWith("/find-slot/")) {
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 16);
    reply(response, 200, { date: `${tomorrow}:00` });
  } else if (route === "/posts" && request.method === "POST") {
    create(fake, body, response);
  } else if (route === "/posts") {
    const from = url.searchParams.get("startDate") ?? "";
    const to = url.searchParams.get("endDate") ?? "";
    const posts = fake.posts.filter(({ publishDate }) => publishDate >= from && publishDate <= to);
    reply(response, 200, { posts });
  } else if (route.startsWith("/posts/") && request.method === "DELETE") {
    const id = route.slice("/posts/".length);
    fake.posts = fake.posts.filter((post) => post.id !== id);
    reply(response, 200, { id });
  } else {
    reply(response, 404, { msg: "Not found" });
  }
};

export const startFakePostiz = async (port = 0): Promise<FakePostiz> => {
  const server = createServer((request, response) => {
    void answer(fake, request, response);
  });
  await new Promise<void>((resolve) => {
    server.listen(port, "127.0.0.1", resolve);
  });
  const address = server.address();
  const used = typeof address === "object" && address ? address.port : port;
  const fake: FakePostiz = {
    address: `http://127.0.0.1:${String(used)}`,
    channels: [
      { disabled: false, id: "yt", identifier: "youtube", name: "Story Tube" },
      { disabled: false, id: "ig", identifier: "instagram-standalone", name: "Story Gram" },
      { disabled: false, id: "x", identifier: "x", name: "Not used" },
    ],
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => {
          resolve();
        });
      }),
    failures: [],
    posts: [],
    refusesPictures: false,
    requests: [],
    uploadBase: "https://media.example",
    uploads: 0,
  };
  return fake;
};
