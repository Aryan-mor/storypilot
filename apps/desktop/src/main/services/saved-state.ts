import type { Problem } from "@packages/core/problem";
import { createTurns } from "./in-turn";

export type Changed<Store> = Problem | { ok: true; store: Store };

export interface SavedState<Store> {
  change: (compute: (store: Store) => Changed<Store>) => Promise<Changed<Store>>;
  read: () => Store;
}

/**
 * Keeps one saved value in memory, because a job starts at once. Changes run one after another, and
 * one counts only when it is saved.
 */
export const createSavedState = <Store>(
  initial: Store,
  write: (store: Store) => Promise<void>,
): SavedState<Store> => {
  let current = initial;
  const inTurn = createTurns();

  const apply = async (compute: (store: Store) => Changed<Store>): Promise<Changed<Store>> => {
    const result = compute(current);
    // Nothing is written when nothing changed, which also works where nothing can be saved.
    if (result.ok && result.store !== current) {
      await write(result.store);
      current = result.store;
    }
    return result;
  };

  return {
    change: (compute) => inTurn(() => apply(compute)),
    read: () => current,
  };
};
