import { describe, expect, it } from "vitest";
import type { ServiceStore } from "@packages/services/settings";
import type { ServiceInput } from "../../shared/services";
import { EMPTY_STORE, saveService, type Change } from "./service-settings";
import { draftTarget, listConnections, savedTarget } from "./test-target";

const ID = "3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41";
const input: ServiceInput = {
  baseUrl: "https://a.example.com/v1",
  command: "",
  name: "Mine",
  secret: "saved-key",
  type: "custom",
};

const storeOf = (change: Change): ServiceStore => {
  if (!change.ok) {
    throw new Error(change.problem);
  }
  return change.store;
};

const saved = storeOf(saveService(EMPTY_STORE, input, ID));

describe("savedTarget", () => {
  it("uses the saved key of a stored service", () => {
    expect(savedTarget(ID, saved, [], undefined)).toEqual({
      baseUrl: "https://a.example.com/v1",
      kind: "custom",
      secret: "saved-key",
    });
  });

  it("finds the built-in Chrome services", () => {
    expect(savedTarget("gemini", EMPTY_STORE, [], undefined)).toEqual({ kind: "gemini" });
    expect(savedTarget("flow", EMPTY_STORE, [], undefined)).toEqual({ kind: "flow" });
  });
});

describe("draftTarget", () => {
  it("keeps the saved key when the form leaves it empty and the address is the same", () => {
    expect(draftTarget({ ...input, id: ID, secret: "" }, saved)).toMatchObject({
      secret: "saved-key",
    });
  });

  it("does not send the saved key to another address", () => {
    const target = draftTarget(
      { ...input, baseUrl: "https://b.example.com/v1", id: ID, secret: "" },
      saved,
    );
    expect(target).toMatchObject({ secret: "" });
    expect(JSON.stringify(target)).not.toContain("saved-key");
  });

  it("uses a newly typed key for a new address", () => {
    expect(
      draftTarget(
        { ...input, baseUrl: "https://b.example.com/v1", id: ID, secret: "new-key" },
        saved,
      ),
    ).toMatchObject({ baseUrl: "https://b.example.com/v1", secret: "new-key" });
  });

  it("does not save anything", () => {
    draftTarget({ ...input, name: "Other", secret: "typed" }, EMPTY_STORE);
    expect(EMPTY_STORE.services).toEqual([]);
  });
});

describe("listConnections", () => {
  it("lists built-in services, saved ones and plugins, without keys", () => {
    const listed = listConnections(
      saved,
      [{ id: "placeholder", makes: ["picture"], name: "Placeholder", settings: [], version: "1" }],
      true,
    );
    expect(listed.map(({ id }) => id)).toEqual([
      "gemini",
      "flow",
      ID,
      "plugin:placeholder",
      "postiz",
    ]);
    expect(JSON.stringify(listed)).not.toContain("saved-key");
  });
});
