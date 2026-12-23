import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

/** Loads the open page again when someone else, such as an agent, changed saved data. */
export const useLiveData = (): void => {
  const router = useRouter();
  useEffect(
    () =>
      window.storypilot.onDataChanged(() => {
        void router.invalidate();
      }),
    [router],
  );
};
