import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { once } from "node:events";
import { createServer, request } from "node:http";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import type { AppServices } from "./app-context";
import { APP_TOOLS } from "./app-tools";
import type { TokenStore } from "./door/token";
import { openMcpLink, type McpLink } from "./mcp-link";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../db/migrations");
const GONE_ID = "0b9f4d5e-3c1a-4c57-9f0e-2d7b8a6c5e41";

interface Setup {
  mcpServers: { storypilot: { headers: { Authorization: string }; url: string } };
}

const createMemoryStore = (): TokenStore => {
  let saved: string | undefined;
  return {
    read: () => Promise.resolve(saved),
    remove: () => {
      saved = undefined;
      return Promise.resolve();
    },
    write: (token) => {
      saved = token;
      return Promise.resolve();
    },
  };
};

const onChange = vi.fn();
let db: Database;
let store: TokenStore;
let link: McpLink;
let clients: Client[];

// The tools of the running app have their own tests.
const services = {} as AppServices;

const open = (port = 0): Promise<McpLink> =>
  openMcpLink({ context: { db }, onChange, port, services, store, version: "1.2.3" });

const access = (): Setup["mcpServers"]["storypilot"] => {
  const setup = JSON.parse(link.setup("json") ?? "") as Setup;
  return setup.mcpServers.storypilot;
};

const connect = async ({ headers, url } = access()): Promise<Client> => {
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { ...headers } } }),
  );
  clients.push(client);
  return client;
};

const call = async (client: Client, name: string, input: Record<string, unknown>) => {
  const { content, isError } = await client.callTool({ arguments: input, name });
  const [first] = content;
  return { isError: isError ?? false, text: first?.type === "text" ? first.text : "" };
};

/** A bare request, because `fetch` does not let a caller choose the `Host`. */
const statusFor = async (headers: Record<string, string>, pathname = "/mcp"): Promise<unknown> => {
  const { headers: right, url } = access();
  const sent = request(new URL(pathname, url), {
    headers: { ...right, ...headers },
    method: "POST",
  });
  sent.end("{}");
  const [response] = (await once(sent, "response")) as [{ statusCode: number }];
  return response.statusCode;
};

beforeEach(async () => {
  onChange.mockClear();
  clients = [];
  db = openDatabase(":memory:", MIGRATIONS);
  store = createMemoryStore();
  link = await open();
});

afterEach(async () => {
  await Promise.all(clients.map((client) => client.close()));
  await link.close();
  closeDatabase(db);
});

describe("the tools", () => {
  it("say which ones change or delete something", async () => {
    await link.turnOn();
    const { tools } = await (await connect()).listTools();
    const appTools = new Set(APP_TOOLS.map(({ name }) => name));
    const hints = tools
      .filter(({ name }) => !appTools.has(name))
      .map(({ annotations, name }) => [
        name,
        annotations?.readOnlyHint,
        annotations?.destructiveHint,
      ]);
    expect(hints).toEqual([
      ["projects_chooseCharacters", false, false],
      ["projects_choosePlaces", false, false],
      ["projects_create", false, false],
      ["projects_delete", false, true],
      ["projects_list", true, false],
      ["projects_rename", false, false],
      ["stories_create", false, false],
      ["stories_delete", false, true],
      ["stories_get", true, false],
      ["stories_list", true, false],
      ["stories_rename", false, false],
      ["stories_setLength", false, false],
      ["stories_getFollowTexts", true, false],
      ["stories_setFollowText", false, false],
      ["stories_getStyle", true, false],
      ["stories_setStyle", false, false],
      ["stories_setLanguages", false, false],
      ["episodes_chooseCharacters", false, false],
      ["episodes_choosePlaces", false, false],
      ["episodes_create", false, false],
      ["episodes_delete", false, true],
      ["episodes_list", true, false],
      ["helperSkills_create", false, false],
      ["helperSkills_delete", false, true],
      ["helperSkills_get", true, false],
      ["helperSkills_list", true, false],
      ["helperSkills_setEnabled", false, false],
      ["helperSkills_update", false, false],
      ["covers_get", true, false],
      ["covers_save", false, false],
      ["characters_chooseVoice", false, false],
      ["characters_create", false, false],
      ["characters_delete", false, true],
      ["characters_list", true, false],
      ["characters_removeFacePhoto", false, false],
      ["characters_update", false, false],
      ["looks_create", false, false],
      ["looks_delete", false, true],
      ["looks_removeReference", false, false],
      ["looks_share", false, false],
      ["looks_update", false, false],
      ["places_create", false, false],
      ["places_delete", false, true],
      ["places_list", true, false],
      ["places_update", false, false],
      ["scripts_get", true, false],
      ["scripts_save", false, true],
      ["scripts_setEnding", false, false],
      ["scripts_setVote", false, false],
      ["scripts_setClosing", false, false],
      ["scripts_getVersion", true, false],
      ["scripts_saveVersion", false, false],
      ["scripts_importSequences", false, true],
      ["storyboard_get", true, false],
      ["voice_chooseNarrator", false, false],
      ["voice_get", true, false],
      ["voice_getNarrator", true, false],
      ["publish_getText", true, false],
      ["publish_saveText", false, false],
      ["worlds_addKind", false, false],
      ["worlds_clone", false, false],
      ["worlds_create", false, false],
      ["worlds_delete", false, true],
      ["worlds_deleteKind", false, true],
      ["worlds_list", true, false],
      ["worlds_update", false, false],
      ["worlds_updateKind", false, false],
      ["scripts_saveShot", false, true],
      ["scripts_splitShotBySpeaker", false, true],
      ["scripts_reviewCoverage", true, false],
      ["scripts_setSceneFlashback", false, false],
      ["scripts_setScenePositions", false, false],
      ["scripts_setShotFlashback", false, false],
      ["scripts_setShotFraming", false, false],
      ["scripts_setShotSfx", false, false],
      ["episodes_setVisuals", false, false],
      ["scripts_setShotMovement", false, false],
      ["scripts_setShotSpeaker", false, false],
      ["scripts_setShotVisual", false, false],
      ["stories_getSpeech", true, false],
      ["stories_setSpeech", false, false],
    ]);
  });

  it("create, rename, list and delete a project, and report each change", async () => {
    await link.turnOn();
    const client = await connect();
    const created = await call(client, "projects_create", { name: "  کتاب‌فروشی " });
    const { id } = JSON.parse(created.text) as { id: string };
    await call(client, "projects_rename", { id, name: "Bookshop" });
    expect(onChange).toHaveBeenCalledTimes(2);

    const listed = await call(client, "projects_list", {});
    expect(JSON.parse(listed.text)).toMatchObject([{ id, name: "Bookshop" }]);
    expect(onChange).toHaveBeenCalledTimes(2);

    expect(await call(client, "projects_delete", { id })).toEqual({ isError: false, text: "Done" });
    expect(await call(client, "projects_list", {})).toEqual({ isError: false, text: "[]" });
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it("reads and sets the episode length of a story", async () => {
    await link.turnOn();
    const client = await connect();
    const project = await call(client, "projects_create", { name: "Shop" });
    const { id: projectId } = JSON.parse(project.text) as { id: string };
    const created = await call(client, "stories_create", { projectId, title: "Letter" });
    const { id } = JSON.parse(created.text) as { id: string };
    expect(JSON.parse(created.text)).toMatchObject({ maxSeconds: 180, minSeconds: 60 });
    expect(JSON.parse((await call(client, "stories_get", { id })).text)).toMatchObject({
      maxSeconds: 180,
      minSeconds: 60,
    });
    const partial = await call(client, "stories_setLength", { id, minSeconds: 45 });
    expect(JSON.parse(partial.text)).toMatchObject({ maxSeconds: 180, minSeconds: 45 });
    const invalid = await call(client, "stories_setLength", { id, maxSeconds: 50 });
    expect(invalid.isError).toBe(true);
    expect(invalid.text).toContain("Leave enough time for the pauses and the end card");
    expect(JSON.parse((await call(client, "stories_get", { id })).text)).toMatchObject({
      maxSeconds: 180,
      minSeconds: 45,
    });
  });

  it("creates a story with its languages and rejects a language the story does not have", async () => {
    await link.turnOn();
    const client = await connect();
    const project = JSON.parse((await call(client, "projects_create", { name: "Shop" })).text) as {
      id: string;
    };
    const created = JSON.parse(
      (
        await call(client, "stories_create", {
          languages: ["en"],
          originalLanguage: "en",
          projectId: project.id,
          title: "Only English",
        })
      ).text,
    ) as { id: string; languages: string[]; originalLanguage: string };
    expect(created).toMatchObject({ languages: ["en"], originalLanguage: "en" });
    const listed = JSON.parse(
      (await call(client, "stories_list", { projectId: project.id })).text,
    ) as unknown;
    expect(listed).toMatchObject([{ languages: ["en"], originalLanguage: "en" }]);
    const episodes = JSON.parse(
      (await call(client, "episodes_list", { storyId: created.id })).text,
    ) as { id: string }[];
    const episodeId = episodes[0]?.id;
    const rejected = await call(client, "scripts_getVersion", { episodeId, language: "de" });
    expect(rejected.isError).toBe(true);
    expect(rejected.text).toContain("This story does not use German");
  });

  it.each([
    ["an empty name", "projects_create", { name: " " }, "Give the project a name"],
    [
      "a project that is gone",
      "projects_rename",
      { id: GONE_ID, name: "New" },
      "This project no longer exists",
    ],
  ])("explain %s and change nothing", async (_case, name, input, problem) => {
    await link.turnOn();
    const result = await call(await connect(), name, input);
    expect(result.isError).toBe(true);
    expect(result.text).toContain(problem);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("the door", () => {
  it("is closed until the user turns it on, and again after turning it off", async () => {
    expect(link.status()).toEqual({ state: "off" });
    expect(link.setup("json")).toBeUndefined();
    expect(await link.turnOn()).toEqual({ state: "on" });
    const old = access();
    await connect();
    expect(await link.turnOff()).toEqual({ state: "off" });
    await expect(connect(old)).rejects.toThrow();
    expect(await store.read()).toBeUndefined();
  });

  it.each([
    ["no token", { authorization: "" }, 401],
    ["a wrong token", { authorization: `Bearer ${"0".repeat(64)}` }, 401],
    ["a website", { origin: "https://example.com" }, 403],
    ["a website on this computer", { origin: "http://localhost:3000" }, 403],
    ["a page without an origin", { origin: "null" }, 403],
    ["another host name", { host: "example.com" }, 403],
  ])("refuses %s", async (_case, headers, status) => {
    await link.turnOn();
    expect(await statusFor(headers)).toBe(status);
  });

  it("serves nothing next to the MCP address", async () => {
    await link.turnOn();
    expect(await statusFor({}, "/other")).toBe(404);
  });

  it("locks out the old token after a new one is made", async () => {
    await link.turnOn();
    const old = access();
    await connect();
    await link.renewToken();
    await expect(connect({ ...access(), headers: old.headers })).rejects.toThrow();
    await expect(connect()).resolves.toBeDefined();
  });

  it("keeps the token after a restart", async () => {
    await link.turnOn();
    const before = access();
    await link.close();
    link = await open(Number(new URL(before.url).port));
    expect(access()).toEqual(before);
    await expect(connect()).resolves.toBeDefined();
  });

  it("explains a port that is in use, and works once it is free", async () => {
    const other = createServer().listen(0, "127.0.0.1");
    await once(other, "listening");
    const address = other.address();
    const port = typeof address === "object" && address ? address.port : 0;
    link = await open(port);
    const status = await link.turnOn();
    expect(status).toMatchObject({ state: "unavailable" });
    expect(status).toHaveProperty("problem", expect.stringContaining(`using port ${port}`));

    other.close();
    await once(other, "close");
    expect(await link.turnOn()).toEqual({ state: "on" });
  });
});

describe("the setup text", () => {
  it("is one command for Claude Code, with the header last", async () => {
    await link.turnOn();
    const { headers, url } = access();
    expect(link.setup("claudeCode")).toBe(
      `claude mcp add --scope user --transport http storypilot ${url} --header "Authorization: ${headers.Authorization}"`,
    );
  });
});
