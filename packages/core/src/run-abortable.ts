import { toProblem } from "./problem";

/**
 * Runs async work and returns what stops it. A stop aborts the signal, and whatever comes after it
 * is ignored. Neither callback runs before this returns.
 */
export const runAbortable = <Result>(
  work: (signal: AbortSignal) => Promise<Result>,
  onDone: (result: Result) => void,
  onFailed: (problem: string) => void,
): (() => void) => {
  const controller = new AbortController();
  const { signal } = controller;
  // Async, so that also an error thrown at once reaches the callback only later.
  const run = async (): Promise<Result> => work(signal);
  void run().then(
    (result) => {
      if (!signal.aborted) {
        onDone(result);
      }
    },
    (error: unknown) => {
      if (!signal.aborted) {
        onFailed(toProblem(error).problem);
      }
    },
  );
  return () => {
    controller.abort();
  };
};
