import { toCamel } from "./wire";

/** Calls `report` for each new value, so that a repeated state is told once. */
export const onNewValue = <Value>(
  report: ((value: Value) => void) | undefined,
): ((value: Value | null | undefined) => void) => {
  let last: Value | undefined;
  return (value) => {
    if (value !== null && value !== undefined && value !== last) {
      last = value;
      report?.(value);
    }
  };
};

/** The step under this app's name. Undefined for one that is not shown, such as `in_line`. */
export const stepName = <Step extends string>(
  steps: readonly Step[],
  wireStep: string,
): Step | undefined => {
  const name = toCamel(wireStep);
  return steps.find((step) => step === name);
};
