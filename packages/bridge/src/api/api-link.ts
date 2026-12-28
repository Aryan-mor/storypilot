import { openKeyedDoor, type DoorStatus } from "../keyed-door";
import type { TokenStore } from "../token";
import type { ApiActivity } from "./activity";
import { serveApi, type ApiOptions } from "./api-server";
import { setupText } from "./setup-text";

interface ApiLinkOptions extends Omit<ApiOptions, "token"> {
  store: TokenStore;
}

export interface ApiLink {
  activity: () => ApiActivity;
  close: () => Promise<void>;
  /** Makes a new key, so programs with the old one are locked out. Their requests stop. */
  renewToken: () => Promise<DoorStatus>;
  /** What the user gives to a program. Contains the key. Undefined while the API is not on. */
  setup: () => string | undefined;
  status: () => DoorStatus;
  /** Stops the request that runs now. */
  stop: () => void;
  turnOff: () => Promise<DoorStatus>;
  turnOn: () => Promise<DoorStatus>;
}

/** Lets programs on this computer use Gemini and Flow. It is on when a key is saved. */
export const openApiLink = async ({ store, ...options }: ApiLinkOptions): Promise<ApiLink> => {
  const { close, current, renewToken, status, turnOff, turnOn } = await openKeyedDoor(
    store,
    (token) => serveApi({ ...options, token }),
  );

  return {
    activity: () => current()?.door.activity() ?? { running: undefined, waiting: 0 },
    close,
    renewToken,
    setup: () => {
      const open = current();
      return open && setupText(options.hostName, open.door.port, open.token);
    },
    status,
    stop: () => {
      current()?.door.stop();
    },
    turnOff,
    turnOn,
  };
};
