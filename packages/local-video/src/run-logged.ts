import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { dropLateOutput, killTree, TREE_OPTIONS } from "@packages/services/process-tree";

const STALL_MS = 10 * 60_000;

export interface Program {
  args: readonly string[];
  cwd: string;
  env?: NodeJS.ProcessEnv;
  file: string;
}

export interface LoggedOptions {
  /** The file that gets everything that the program says. */
  log: string;
  onLine: (line: string) => void;
  /** Ends the program and everything that it started. */
  signal: AbortSignal;
  /** How long it may say nothing before it is ended. */
  stallMs?: number | undefined;
}

/**
 * Runs a program that reports while it works, and resolves with its exit code. Rejects when it
 * cannot start, is stopped or no longer says anything.
 */
export const runLogged = (
  { args, cwd, env, file }: Program,
  { log, onLine, signal, stallMs = STALL_MS }: LoggedOptions,
): Promise<number | null> =>
  new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const child = spawn(file, args, {
      ...TREE_OPTIONS,
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const saved = createWriteStream(log, { flags: "a" });
    // A full drive must not end the video, which the log is only about.
    saved.on("error", () => undefined);
    const failures: Error[] = [];

    const end = (problem: string): void => {
      failures.push(new Error(problem));
      killTree(child);
    };
    const stop = (): void => {
      end("The video was stopped");
    };
    const stalled = setTimeout(() => {
      end("The engine said nothing for too long, so it was stopped. Try again");
    }, stallMs);

    // A status line is written over the one before it, so it ends with a carriage return.
    const readLines = (stream: NodeJS.ReadableStream): void => {
      let rest = "";
      const report = (line: string): void => {
        const text = line.trimEnd();
        if (text) {
          saved.write(`${text}\n`);
          onLine(text);
        }
      };
      stream.setEncoding("utf8");
      stream.on("data", (chunk: string) => {
        stalled.refresh();
        const lines = (rest + chunk).split(/[\r\n]+/);
        rest = lines.pop() ?? "";
        lines.forEach(report);
      });
      stream.on("end", () => {
        report(rest);
      });
    };
    readLines(child.stdout);
    readLines(child.stderr);
    dropLateOutput(child);

    signal.addEventListener("abort", stop, { once: true });
    child.on("error", (cause) => {
      failures.push(new Error("The engine could not start", { cause }));
    });
    child.on("close", (code) => {
      clearTimeout(stalled);
      signal.removeEventListener("abort", stop);
      saved.end(() => {
        const [failure] = failures;
        if (failure) {
          reject(failure);
        } else {
          resolve(code);
        }
      });
    });
  });
