import { toProblem } from "./problem";

/** A failure that is a warning of the service, so nothing starts there until the user looked. */
export class ServiceWarning extends Error {
  override readonly name = "ServiceWarning";
}

/** For work that reports on its way: what comes after a stop is dropped. */
export const unlessAborted =
  <Value>(signal: AbortSignal, report: (value: Value) => void): ((value: Value) => void) =>
  (value) => {
    if (!signal.aborted) {
      report(value);
    }
  };

/**
 * Runs async work and returns what stops it. A stop aborts the signal, and whatever comes after it
 * is ignored. Neither callback runs before this returns.
 */
export const runAbortable = <Result>(
  work: (signal: AbortSignal) => Promise<Result>,
  onDone: (result: Result) => void,
  onFailed: (problem: string, isWarning: boolean) => void,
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
        onFailed(toProblem(error).problem, error instanceof ServiceWarning);
      }
    },
  );
  return () => {
    controller.abort();
  };
};
