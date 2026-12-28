import { describe, expect, it } from "vitest";
import { keepAccount } from "./account-url";

describe("keepAccount", () => {
  it("keeps the account that the address uses", () => {
    expect(keepAccount("https://flow.google.com/u/1/project/a", "/project/b")).toBe(
      "https://flow.google.com/u/1/project/b",
    );
    expect(keepAccount("https://flow.google.com/project/a?authuser=x%40y.com", "/")).toBe(
      "https://flow.google.com/?authuser=x%40y.com",
    );
    expect(keepAccount("https://gemini.google.com/u/2/app/abc", "/app")).toBe(
      "https://gemini.google.com/u/2/app",
    );
  });
});
