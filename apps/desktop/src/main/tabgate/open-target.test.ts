import { describe, expect, it, vi } from "vitest";
import { openTabgate } from "./open-target";

const opener = (isRegistered: boolean) => ({
  isRegistered: () => isRegistered,
  openExternal: vi.fn(() => Promise.resolve()),
});

describe("opening tabgate", () => {
  it.each([
    ["start", "tabgate://start"],
    ["open", "tabgate://open"],
    ["download", "https://github.com/Aryan-mor/tabgate/releases/latest"],
  ])("opens only its own address for %s", async (target, address) => {
    const tools = opener(true);
    await openTabgate(target, tools);
    expect(tools.openExternal).toHaveBeenCalledExactlyOnceWith(address);
  });

  it("refuses an address from the UI", async () => {
    const tools = opener(true);
    await expect(openTabgate("https://example.com", tools)).rejects.toThrow();
    expect(tools.openExternal).not.toHaveBeenCalled();
  });

  it("offers only the download where tabgate is not registered", async () => {
    const tools = opener(false);
    await expect(openTabgate("open", tools)).rejects.toThrow("tabgate open");
    await openTabgate("download", tools);
    expect(tools.openExternal).toHaveBeenCalledOnce();
  });
});
