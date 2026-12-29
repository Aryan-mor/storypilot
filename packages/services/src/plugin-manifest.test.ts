import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makePicture } from "./make-picture";
import { readPlugin } from "./plugin-manifest";

const EXAMPLE = path.join(import.meta.dirname, "../../../examples/plugins/placeholder");
const MANIFEST = { id: "one", main: "index.js", makes: ["picture"], name: "One", version: "1" };

const FIELD = { key: "name", label: "Name", type: "text" };
const withSettings = (settings: unknown) => ({ ...MANIFEST, settings });

let folder: string;
const readWith = async (manifest: unknown) => {
  const text = typeof manifest === "string" ? manifest : JSON.stringify(manifest);
  await writeFile(path.join(folder, "plugin.json"), text);
  return readPlugin(folder);
};

beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-manifest-test-"));
  await writeFile(path.join(folder, "index.js"), "");
});
afterAll(() => rm(folder, { force: true, recursive: true }));

describe("a plugin folder", () => {
  it("is read, also when the file starts with a byte order mark", async () => {
    const plugin = await readWith(`\uFEFF${JSON.stringify(MANIFEST)}`);
    expect(plugin).toEqual({ ...MANIFEST, main: path.join(folder, "index.js"), settings: [] });
  });

  it("is read with its settings", async () => {
    const settings = [
      { hint: "From your account", key: "apiKey", label: "API key", type: "secret" },
      { key: "style", label: "Style", options: ["Photo", "Drawing"], type: "choice" },
    ];
    expect(await readWith({ ...MANIFEST, settings })).toMatchObject({ settings });
  });

  it.each([
    ["no JSON", "{", "not valid JSON"],
    ["a bad id", { ...MANIFEST, id: "../x" }, '"id"'],
    ["a long name", { ...MANIFEST, name: "n".repeat(61) }, '"name"'],
    ["a name with a line break", { ...MANIFEST, name: "One\nSafe" }, '"name"'],
    ["no work", { ...MANIFEST, makes: [] }, '"makes"'],
    ["an unknown work", { ...MANIFEST, makes: ["video"] }, "needs a newer StoryPilot"],
    ["a missing script", { ...MANIFEST, main: "gone.js" }, "no file"],
    ["another kind of file", { ...MANIFEST, main: "plugin.json" }, '"main"'],
    ["a way out", { ...MANIFEST, main: "a/../../index.js" }, '"main"'],
    ["a way out with backslashes", { ...MANIFEST, main: String.raw`a\..\..\index.js` }, '"main"'],
    ["a full path", { ...MANIFEST, main: "/index.js" }, '"main"'],
    ["a drive", { ...MANIFEST, main: "C:index.js" }, '"main"'],
    ["settings that are no list", withSettings({}), '"settings"'],
    ["a setting that is no object", withSettings(["key"]), '"settings"'],
    ["a bad key", withSettings([{ ...FIELD, key: "__proto__" }]), '"key"'],
    ["no type", withSettings([{ key: "name", label: "Name" }]), '"settings"'],
    ["no label", withSettings([{ ...FIELD, label: "" }]), '"label"'],
    ["an unknown type", withSettings([{ ...FIELD, type: "file" }]), "needs a newer StoryPilot"],
    ["a choice without options", withSettings([{ ...FIELD, type: "choice" }]), '"options"'],
    [
      "the same option twice",
      withSettings([{ ...FIELD, options: ["a", "a"], type: "choice" }]),
      '"options"',
    ],
    ["the same key twice", withSettings([FIELD, FIELD]), "different keys"],
    [
      "too many settings",
      withSettings(Array.from({ length: 11 }, (_, at) => ({ ...FIELD, key: `k${String(at)}` }))),
      "up to 10",
    ],
  ])("is refused with %s", async (_name, manifest, message) => {
    await expect(readWith(manifest)).rejects.toThrow(message);
  });

  it("is refused without plugin.json", async () => {
    await expect(readPlugin(path.join(folder, "nothing"))).rejects.toThrow("no plugin.json");
  });
});

describe("the example plugin", () => {
  it.each([
    ["9:16", 180, 320],
    ["16:9", 320, 180],
  ] as const)("makes a %s picture", async (shape, width, height) => {
    const { main, makes } = await readPlugin(EXAMPLE);
    expect(makes).toEqual(["picture"]);
    const picture = await makePicture(
      { program: { args: [main], file: process.execPath }, type: "plugin" },
      "",
      { references: [], request: { prompt: "A boat", shape, size: "1k" } },
      new AbortController().signal,
    );
    const header = new DataView(picture.bytes.buffer);
    expect(picture.mediaType).toBe("image/png");
    expect([header.getUint32(16), header.getUint32(20)]).toEqual([width, height]);
  });
});
