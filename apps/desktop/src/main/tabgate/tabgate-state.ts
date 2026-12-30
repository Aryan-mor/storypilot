import type { TabgateHello, TabgateStatus } from "@packages/services/tabgate/schemas";
import { createTabgateClient } from "@packages/services/tabgate/tabgate-client";
import { hasCode } from "@packages/services/tabgate/tabgate-error";
import type { TabgateSituation } from "../../shared/tabgate";
import type { TabgateSettings } from "./tabgate-store";

/** The oldest API of tabgate that this app can use. */
const MIN_API_VERSION = 1;

interface Surroundings {
  address: string;
  /** Whether this computer knows the address `tabgate://`, which the installer registers. */
  isRegistered: () => boolean;
}

/** Why no hello came back. */
const absent = (error: unknown, isRegistered: () => boolean): TabgateSituation => {
  if (!hasCode(error, "unreachable")) {
    return { state: "otherProgram" };
  }
  return { state: isRegistered() ? "notRunning" : "notInstalled" };
};

const ofStatus = ({ chrome, warnings }: TabgateStatus): TabgateSituation => {
  if (warnings.length > 0) {
    const shown = warnings.map(({ message, site }) => ({ message, site }));
    return { state: "warning", warnings: shown };
  }
  if (chrome === "unpaired") {
    return { state: "chromeNotPaired" };
  }
  return { state: chrome === "connected" ? "ready" : "chromeOffline" };
};

/** The server proves that it knows the key before the key is sent to it. */
const ofConnection = async ({
  address,
  app_id: appId,
  key,
}: TabgateSettings): Promise<TabgateSituation> => {
  const client = createTabgateClient({ address, key });
  try {
    await client.prove(appId);
    return ofStatus(await client.status());
  } catch (error) {
    if (hasCode(error, "app_not_found") || hasCode(error, "invalid_api_key")) {
      return { state: "removed" };
    }
    return { state: hasCode(error, "unreachable") ? "notRunning" : "otherProgram" };
  }
};

const ofHello = async (
  { apiVersion }: TabgateHello,
  saved: TabgateSettings | undefined,
): Promise<TabgateSituation> => {
  if (apiVersion < MIN_API_VERSION) {
    return { state: "tooOld" };
  }
  return saved ? ofConnection(saved) : { problem: "", state: "notConnected" };
};

/**
 * How things are with the tabgate at this address, and its version, which is null when it does not
 * answer. Without a connection, no key is used.
 */
export const readSituation = async (
  { address, isRegistered }: Surroundings,
  saved: TabgateSettings | undefined,
): Promise<{ situation: TabgateSituation; version: string | null }> => {
  let hello: TabgateHello;
  try {
    hello = await createTabgateClient({ address }).hello();
  } catch (error) {
    return { situation: absent(error, isRegistered), version: null };
  }
  return { situation: await ofHello(hello, saved), version: hello.version };
};
