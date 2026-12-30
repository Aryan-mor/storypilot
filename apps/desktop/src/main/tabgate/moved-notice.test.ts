import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ServiceStore } from "@packages/services/settings";
import { takeMovedNotice } from "./moved-notice";

const DEFAULTS: ServiceStore = { choices: {}, services: [] };
const OTHER = { modelId: "model", serviceId: "other" };

let folder: string;

const save = (name: string): Promise<void> => writeFile(path.join(folder, name), "");

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-notice-"));
});

afterEach(() => rm(folder, { force: true, recursive: true }));

describe("the notice after the update", () => {
  it("is due once for a user who paired the extension", async () => {
    await save("extension-pairing.bin");
    await expect(takeMovedNotice(folder, DEFAULTS)).resolves.toBe(true);
    await expect(takeMovedNotice(folder, DEFAULTS)).resolves.toBe(false);
  });

  it("is not for a new user", async () => {
    await expect(takeMovedNotice(folder, DEFAULTS)).resolves.toBe(false);
  });

  it("is not for a user who already connected tabgate", async () => {
    await save("extension-pairing.bin");
    await save("tabgate.bin");
    await expect(takeMovedNotice(folder, DEFAULTS)).resolves.toBe(false);
  });

  it("is not for a user of other services", async () => {
    await save("extension-pairing.bin");
    const services = { choices: { chat: OTHER, picture: OTHER }, services: [] };
    await expect(takeMovedNotice(folder, services)).resolves.toBe(false);
  });
});
