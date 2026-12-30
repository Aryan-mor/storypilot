import { setTimeout as sleep } from "node:timers/promises";
import type { Computer } from "./computer";

const CARD_MEMORY_MB = 4096;
const MEMORY_GB = 24;
/** A computer with less memory never has that much free, and the engine then takes less. */
const MEMORY_SHARE = 0.6;
const BUSY_LOAD = 0.3;
/** The card starts to slow itself down a few degrees above this. */
const HOT_DEGREES = 83;
const COOL_DEGREES = 70;
const COOLING_LIMIT_MS = 10 * 60_000;

/** One look can catch a short peak, or the moment between two jobs. */
const LOOKS = 2;
const LOOK_AGAIN_MS = 1000;
const WAIT_MS = 5000;

export interface WaitTimes {
  lookAgainMs: number;
  waitMs: number;
}

const oneDecimal = (value: number): string => value.toFixed(1);

/** Why a video cannot start now, or undefined when the computer is free. */
export const findBusyReason = (
  { card, freeMemoryGb, memoryGb }: Computer,
  isCooling: boolean,
): string | undefined => {
  if (!card) {
    return "The graphics card does not answer";
  }
  if (card.temperature >= (isCooling ? COOL_DEGREES : HOT_DEGREES)) {
    return `The graphics card cools down (${String(card.temperature)} °C)`;
  }
  if (card.load > BUSY_LOAD) {
    return "Another program is using the graphics card";
  }
  if (card.freeMemoryMb < CARD_MEMORY_MB) {
    return `Another program is using the memory of the graphics card (${oneDecimal(card.freeMemoryMb / 1024)} GB free, 4 GB needed)`;
  }
  const needed = Math.min(MEMORY_GB, memoryGb * MEMORY_SHARE);
  if (freeMemoryGb < needed) {
    return `Too little memory (RAM) is free (${oneDecimal(freeMemoryGb)} GB, ${oneDecimal(needed)} GB needed). Close some programs`;
  }
  return undefined;
};

/** Only one program at a time can use the graphics card for a video. Rejects when it stays hot. */
export const waitUntilFree = async (
  read: () => Promise<Computer>,
  onWaiting: (reason: string) => void,
  signal: AbortSignal,
  { lookAgainMs, waitMs }: WaitTimes = { lookAgainMs: LOOK_AGAIN_MS, waitMs: WAIT_MS },
): Promise<void> => {
  let coolingSince: number | undefined;
  let freeLooks = 0;
  while (freeLooks < LOOKS) {
    signal.throwIfAborted();
    const computer = await read();
    const reason = findBusyReason(computer, coolingSince !== undefined);
    const isHot =
      (computer.card?.temperature ?? 0) >=
      (coolingSince === undefined ? HOT_DEGREES : COOL_DEGREES);
    coolingSince = isHot ? (coolingSince ?? Date.now()) : undefined;
    if (coolingSince !== undefined && Date.now() - coolingSince > COOLING_LIMIT_MS) {
      throw new Error("The graphics card stays hot. Check that its fans are free, then try again.");
    }
    if (reason === undefined) {
      freeLooks += 1;
    } else {
      freeLooks = 0;
      onWaiting(reason);
    }
    if (freeLooks < LOOKS) {
      await sleep(reason === undefined ? lookAgainMs : waitMs, undefined, { signal });
    }
  }
};
