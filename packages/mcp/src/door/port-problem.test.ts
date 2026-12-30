import { describe, expect, it } from "vitest";
import { portProblem } from "./port-problem";

const failure = (code: string): NodeJS.ErrnoException =>
  Object.assign(new Error("listen failed"), { code });

describe("a port problem", () => {
  it("says which port is taken and which app to start again", () => {
    expect(portProblem(failure("EADDRINUSE"), 1234, "StoryPilot").message).toBe(
      "Another program is using port 1234. Close it, then start StoryPilot again.",
    );
  });

  it("keeps any other error", () => {
    const error = failure("EACCES");
    expect(portProblem(error, 1234, "StoryPilot")).toBe(error);
  });
});
