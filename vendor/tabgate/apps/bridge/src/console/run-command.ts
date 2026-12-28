import { SITES, type Site } from "@packages/bridge/warnings/warning-lock";
import { accountsSchema } from "@packages/protocol/accounts";
import type { Bridge } from "../open-bridge";
import { describeActivity, describeExtension, describeWarnings } from "./describe";

export const HELP = `Commands:
  status               what runs now
  pair                 get a code for the Chrome extension
  unpair               forget the extension
  setup                show what a program needs, with the key
  new key              lock out programs that have the old key
  stop                 stop the request that runs now
  unlock flow|gemini   lift a warning, after you looked at the site
  accounts [emails]    show or set the Google accounts to use; "accounts all" allows every one
  quit                 close tabgate`;

interface Command {
  bridge: Bridge;
  /** What follows the name of the command. */
  rest: string[];
  write: (text: string) => void;
}

const isSite = (word: string | undefined): word is Site => SITES.some((site) => site === word);

const unlock = ({ bridge, rest: [site], write }: Command): void => {
  if (!isSite(site)) {
    write("Type: unlock flow, or unlock gemini.");
    return;
  }
  bridge.warnings.unlock(site);
  write("Unlocked.");
};

const accounts = ({ bridge, rest, write }: Command): void => {
  if (rest.length > 0) {
    const list = accountsSchema.safeParse(rest[0] === "all" ? [] : rest);
    if (!list.success) {
      write("These are not all email addresses, or they are too many. Nothing was saved.");
      return;
    }
    bridge.accounts.write(list.data);
  }
  const saved = bridge.accounts.read();
  write(saved.length > 0 ? `Accounts: ${saved.join(", ")}` : "Every signed-in account is allowed.");
};

const renewKey = async ({ bridge, write }: Command): Promise<void> => {
  const door = await bridge.api.renewToken();
  write(
    door.state === "unavailable"
      ? door.problem
      : 'The key is new. Type "setup" to give it to your program.',
  );
};

const COMMANDS: Record<string, (command: Command) => Promise<void> | void> = {
  accounts,
  help: ({ write }) => {
    write(HELP);
  },
  "new key": renewKey,
  pair: ({ bridge, write }) => {
    const { code } = bridge.extension.startPairing();
    write(`Pairing code: ${code}. Enter it in the popup of the extension within 5 minutes.`);
  },
  setup: ({ bridge, write }) => {
    write(bridge.api.setup() ?? "The API is not on.");
  },
  status: ({ bridge, write }) => {
    write(describeExtension(bridge.extension.status()));
    write(describeActivity(bridge.api.activity()));
    for (const line of describeWarnings(bridge.warnings)) {
      write(line);
    }
  },
  stop: ({ bridge }) => {
    bridge.api.stop();
  },
  unlock,
  unpair: async ({ bridge, write }) => {
    await bridge.extension.unpair();
    write("The extension is forgotten.");
  },
};

/** Does what one typed line asks for. A failure is written, not thrown. */
export const runCommand = async (
  line: string,
  bridge: Bridge,
  write: (text: string) => void,
): Promise<void> => {
  const words = line.trim().split(/\s+/);
  // The one command of two words.
  const [name = "", ...rest] = words.join(" ") === "new key" ? ["new key"] : words;
  if (name === "") {
    return;
  }
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (!command) {
    write('There is no such command. Type "help".');
    return;
  }
  try {
    await command({ bridge, rest, write });
  } catch (error) {
    write(error instanceof Error ? error.message : String(error));
  }
};
