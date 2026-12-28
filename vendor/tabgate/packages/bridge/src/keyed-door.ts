import { randomHex } from "@packages/protocol/proof";
import { toProblem } from "./problem";
import type { TokenStore } from "./token";

export type DoorStatus = { problem: string; state: "unavailable" } | { state: "off" | "on" };

export interface KeyedDoor<Door> {
  close: () => Promise<void>;
  /** The open server and its key. Undefined while it is not on. */
  current: () => { door: Door; token: string } | undefined;
  /** Makes a new key, so programs with the old one are locked out. */
  renewToken: () => Promise<DoorStatus>;
  status: () => DoorStatus;
  turnOff: () => Promise<DoorStatus>;
  turnOn: () => Promise<DoorStatus>;
}

/** A server that only programs with its key may use. It is on when a key is saved, so it starts off. */
export const openKeyedDoor = async <Door extends { close: () => Promise<void> }>(
  store: TokenStore,
  serve: (token: string) => Promise<Door>,
): Promise<KeyedDoor<Door>> => {
  let token = await store.read();
  let door: Door | undefined;
  let problem = "";

  const status = (): DoorStatus => {
    if (problem) {
      return { problem, state: "unavailable" };
    }
    return { state: door ? "on" : "off" };
  };

  const close = async (): Promise<void> => {
    await door?.close();
    door = undefined;
  };

  const createToken = async (): Promise<string> => {
    const created = randomHex();
    await store.write(created);
    return created;
  };

  const turnOn = async (): Promise<DoorStatus> => {
    await close();
    try {
      token ??= await createToken();
      door = await serve(token);
      problem = "";
    } catch (error) {
      ({ problem } = toProblem(error));
    }
    return status();
  };

  const turnOff = async (): Promise<DoorStatus> => {
    await close();
    await store.remove();
    token = undefined;
    problem = "";
    return status();
  };

  if (token) {
    await turnOn();
  }

  return {
    close,
    current: () => (door && token ? { door, token } : undefined),
    renewToken: async () => {
      await turnOff();
      return turnOn();
    },
    status,
    turnOff,
    turnOn,
  };
};
