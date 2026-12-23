import { useEffect, useState } from "react";
import type { ExtensionStatus } from "../../../../shared/extension";

export const useExtensionStatus = (savedStatus: ExtensionStatus): ExtensionStatus => {
  const [status, setStatus] = useState(savedStatus);

  useEffect(() => {
    const stop = window.storypilot.extension.onStatus(setStatus);
    // It may have changed between loading the page and listening.
    void window.storypilot.extension.read().then(setStatus);
    return stop;
  }, []);

  return status;
};
