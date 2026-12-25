import { mkdir, mkdtemp, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPluginFolder, type PluginFolder } from "./plugin-folder";

let base: string;
let root: string;
let plugins: PluginFolder;

const createSource = async (name: string, version: string, id = "one"): Promise<string> => {
  const folder = path.join(base, name);
  await mkdir(folder, { recursive: true });
  const manifest = { id, main: "index.js", makes: ["picture"], name: "One", version };
  await writeFile(path.join(folder, "plugin.json"), JSON.stringify(manifest));
  await writeFile(path.join(folder, "index.js"), "");
  return folder;
};

const install = async (source: string): Promise<void> => {
  const { plugin } = await plugins.inspect(source);
  await plugins.install(source, plugin);
};

const versions = () => plugins.read().map(({ version }) => version);

beforeEach(async () => {
  base = await mkdtemp(path.join(tmpdir(), "storypilot-plugin-test-"));
  root = path.join(base, "data", "plugins");
  plugins = createPluginFolder(root);
});
afterEach(() => rm(base, { force: true, maxRetries: 10, recursive: true }));

describe("installed plugins", () => {
  it("are installed, replaced and removed", async () => {
    await install(await createSource("first", "1"));
    const second = await createSource("second", "2");
    expect(await plugins.inspect(second)).toMatchObject({ replaces: "version 1" });
    await install(second);
    expect(versions()).toEqual(["2"]);
    await plugins.remove("one");
    expect(versions()).toEqual([]);
    expect(await readdir(root)).toEqual([]);
  });

  it("stay as they are when the copy fails", async () => {
    await install(await createSource("first", "1"));
    const second = await createSource("second", "2");
    await symlink(base, path.join(second, "link"), "junction");
    await expect(install(second)).rejects.toThrow("links");
    expect(versions()).toEqual(["1"]);
    expect(await readdir(root)).toEqual(["one"]);
  });

  it("are not installed when the folder changed since the question", async () => {
    const source = await createSource("first", "1");
    const { plugin } = await plugins.inspect(source);
    await createSource("first", "2");
    await expect(plugins.install(source, plugin)).rejects.toThrow("changed");
    expect(versions()).toEqual([]);
  });

  it("refuse a folder among them, or around them", async () => {
    await install(await createSource("first", "1"));
    await expect(plugins.inspect(path.join(root, "one"))).rejects.toThrow("already among");
    await expect(plugins.inspect(base)).rejects.toThrow("contains");
    await expect(plugins.inspect(root)).rejects.toThrow("already among");
  });

  it("leave out a broken folder, and one with another name than its id", async () => {
    await createSource(path.join("data", "plugins", "one"), "1");
    await createSource(path.join("data", "plugins", ".new-two"), "1", "two");
    await mkdir(path.join(root, "broken"));
    await plugins.load();
    expect(plugins.read().map(({ id }) => id)).toEqual(["one"]);
  });

  it("removes only what is installed", async () => {
    await expect(plugins.remove("..")).rejects.toThrow("not installed");
  });
});
