import { missing } from "./flow-problem";

const POLL_MS = 200;

export const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export const findOne = (selector: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(selector);

export const findAll = (selector: string, root: ParentNode = document): HTMLElement[] => [
  ...root.querySelectorAll<HTMLElement>(selector),
];

export const textOf = (element: Element): string => element.textContent.trim();

export const isVisible = (element: Element): boolean => element.getBoundingClientRect().width > 0;

/** Checks again and again until something is found. Undefined after the timeout. */
export const waitFor = async <Found>(
  find: () => Found | null | undefined,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<Found | undefined> => {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    signal.throwIfAborted();
    const found = find();
    if (found !== null && found !== undefined) {
      return found;
    }
    if (Date.now() >= deadline) {
      return undefined;
    }
    await wait(POLL_MS);
  }
};

export const isTrueSoon = async (
  check: () => boolean,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<boolean> =>
  (await waitFor(() => (check() ? true : undefined), timeoutMs, signal)) ?? false;

export const need = (selector: string, what: string): HTMLElement => {
  const element = findOne(selector);
  if (!element) {
    throw missing(what);
  }
  return element;
};
