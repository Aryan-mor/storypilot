const POLL_MS = 200;
export const PAUSE_MS = { max: 2500, min: 1000 } as const;

export const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** Waits a random moment before an action, so that the site does not get them all at once. */
export const pause = async (signal: AbortSignal): Promise<void> => {
  await wait(PAUSE_MS.min + Math.random() * (PAUSE_MS.max - PAUSE_MS.min));
  signal.throwIfAborted();
};

export const findOne = (selector: string, root: ParentNode = document): HTMLElement | null =>
  root.querySelector<HTMLElement>(selector);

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
