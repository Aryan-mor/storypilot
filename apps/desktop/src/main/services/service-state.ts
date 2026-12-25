import type { ServiceStore } from "@packages/services/settings";
import { createTurns } from "./in-turn";
import type { Change } from "./service-settings";

export interface ServiceState {
  change: (compute: (store: ServiceStore) => Change) => Promise<Change>;
  read: () => ServiceStore;
}

/**
 * Keeps the services in memory, because a job starts at once. Changes run one after another, and
 * one counts only when it is saved.
 */
export const createServiceState = (
  initial: ServiceStore,
  write: (store: ServiceStore) => Promise<void>,
): ServiceState => {
  let current = initial;
  const inTurn = createTurns();

  const apply = async (compute: (store: ServiceStore) => Change): Promise<Change> => {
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
