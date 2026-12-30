import { describe, expect, it } from "vitest";
import { APP_HOST } from "./address";

describe("the host", () => {
  it("is reachable from this computer only", () => {
    expect(APP_HOST).toBe("127.0.0.1");
  });
});
