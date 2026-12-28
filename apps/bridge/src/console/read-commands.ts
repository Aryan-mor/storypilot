import { createInterface } from "node:readline";
import type { Readable } from "node:stream";

interface CommandHandlers {
  /** The input ended. */
  onEnd: () => void;
  onLine: (line: string) => Promise<void>;
}

/**
 * Takes commands only from a person at a terminal, because a command can lift a protection. Lines
 * run one after another. False when there is no terminal.
 */
export const readCommands = (
  input: Readable & { isTTY?: boolean },
  { onEnd, onLine }: CommandHandlers,
): boolean => {
  if (!input.isTTY) {
    return false;
  }
  let done = Promise.resolve();
  createInterface({ input })
    .on("line", (line) => {
      done = done.then(() => onLine(line));
    })
    .on("close", onEnd);
  return true;
};
