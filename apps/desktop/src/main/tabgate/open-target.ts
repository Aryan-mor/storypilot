import { z } from "zod";
import { TABGATE_OPEN_TARGETS, type TabgateOpenTarget } from "../../shared/tabgate";

const ADDRESSES: Record<TabgateOpenTarget, string> = {
  download: "https://github.com/Aryan-mor/tabgate/releases/latest",
  open: "tabgate://open",
  start: "tabgate://start",
};

interface Opener {
  isRegistered: () => boolean;
  openExternal: (address: string) => Promise<void>;
}

/** Opens one of the fixed addresses. The UI only names which one. */
export const openTabgate = async (
  input: unknown,
  { isRegistered, openExternal }: Opener,
): Promise<{ ok: true }> => {
  const target = z.enum(TABGATE_OPEN_TARGETS).parse(input);
  if (target !== "download" && !isRegistered()) {
    throw new Error("StoryPilot cannot open tabgate from here. Run `tabgate open` yourself.");
  }
  await openExternal(ADDRESSES[target]);
  return { ok: true };
};
