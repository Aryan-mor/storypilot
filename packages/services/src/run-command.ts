import { spawn } from "node:child_process";
import { MAX_ANSWER_LENGTH } from "./answer-limits";
import { dropLateOutput, killTree, TREE_OPTIONS } from "./process-tree";

const SHOWN_ERROR_LENGTH = 500;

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

/** Resolves with what the program printed. Rejects when it fails or is stopped. */
export const runProgram = (
  { args = [], env, file, shell = false }: Program,
  { cwd, input, signal }: RunOptions,
): Promise<string> =>
  new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const child = spawn(file, args, {
      ...TREE_OPTIONS,
      cwd,
      env,
      shell,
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
    dropLateOutput(child);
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
