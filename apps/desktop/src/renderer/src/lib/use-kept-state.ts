import { useState } from "react";

const kept = new Map<string, string>();

/** A choice or search that is still there when the user comes back to the page. */
export const useKeptState = (key: string, first: string): [string, (next: string) => void] => {
  const [value, setValue] = useState(() => kept.get(key) ?? first);
  const keep = (next: string): void => {
    kept.set(key, next);
    setValue(next);
  };
  return [value, keep];
};
