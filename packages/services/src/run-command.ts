import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { MAX_ANSWER_LENGTH } from "@packages/protocol/limits";

const SHOWN_ERROR_LENGTH = 500;
/** How long output can still come after the program ended. A program that it left can hold it open. */
const DRAIN_MS = 2000;

export interface Program {
  args?: readonly string[];
  env?: NodeJS.ProcessEnv;
  file: string;
  /** Runs `file` as a command line, exactly as typed. */
  shell?: boolean;
}

export interface RunOptions {
  cwd: string;
  /** Written to the program's standard input. */
  input: string;
  /** Ends the program and everything that it started. */
  signal: AbortSignal;
}

/** Also ends what the program started, which would go on without it. */
const killTree = ({ pid }: ChildProcess): void => {
  if (pid === undefined) {
    return;
  }
  if (process.platform === "win32") {
    // Sync, so that it is done also when the app is quitting.
    spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true });
    return;
  }
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    // Already gone.
  }
};

/** Resolves with what the program printed. Rejects when it fails or is stopped. */
export const runProgram = (
  { args = [], env, file, shell = false }: Program,
  { cwd, input, signal }: RunOptions,
): Promise<string> =>
  new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const child = spawn(file, args, {
      cwd,
      // Its own group, so that the whole group can be ended. Windows uses taskkill instead.
      detached: process.platform !== "win32",
      env,
      shell,
      windowsHide: true,
    });
    let stdout = "";
    let stdoutEnd = "";
    let stderrEnd = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      // One more than allowed, so that a too long answer is noticed.
      stdout = (stdout + chunk).slice(0, MAX_ANSWER_LENGTH + 1);
      stdoutEnd = (stdoutEnd + chunk).slice(-SHOWN_ERROR_LENGTH);
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      stderrEnd = (stderrEnd + chunk).slice(-SHOWN_ERROR_LENGTH);
    });
    // A program that does not read its input is fine, and how it ends tells the rest.
    child.stdin.on("error", () => undefined);
    child.stdin.end(input);

    const stop = (): void => {
      killTree(child);
    };
    signal.addEventListener("abort", stop, { once: true });
    child.on("error", reject);
    child.on("exit", () => {
      setTimeout(() => {
        child.stdout.destroy();
        child.stderr.destroy();
      }, DRAIN_MS).unref();
    });
    child.on("close", (code) => {
      signal.removeEventListener("abort", stop);
      if (signal.aborted) {
        reject(new Error("The program was stopped, or it took too long."));
        return;
      }
      if (code !== 0) {
        const said = (stderrEnd || stdoutEnd).trim();
        reject(new Error(`The program failed. ${said || `Exit code ${String(code)}.`}`));
        return;
      }
      resolve(stdout);
    });
  });
