import { app, safeStorage } from "electron";
import { access, copyFile, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";

/** On Linux without a keyring, Electron "encrypts" with a fixed password, which protects nothing. */
const canEncrypt = async (): Promise<boolean> =>
  (process.platform !== "linux" || safeStorage.getSelectedStorageBackend() !== "basic_text") &&
  (await safeStorage.isAsyncEncryptionAvailable());

/** Keeps one value in a file that only this user account can decrypt. */
export const createEncryptedStore = <Schema extends z.ZodType>(
  fileName: string,
  schema: Schema,
) => {
  const file = (): string => path.join(app.getPath("userData"), fileName);
  return {
    /** Also true for a file that can no longer be decrypted. */
    exists: (): Promise<boolean> =>
      access(file()).then(
        () => true,
        () => false,
      ),
    /** Keeps a copy under another name, so that the next save does not destroy the only one. */
    backUp: (name: string): Promise<void> =>
      copyFile(file(), path.join(app.getPath("userData"), name)),
    /** Undefined when nothing is saved, or when this computer can no longer decrypt it. */
    read: async (): Promise<undefined | z.output<Schema>> => {
      try {
        const { result } = await safeStorage.decryptStringAsync(await readFile(file()));
        return schema.safeParse(JSON.parse(result)).data;
      } catch {
        return undefined;
      }
    },
    remove: (): Promise<void> => rm(file(), { force: true }),
    write: async (value: z.output<Schema>): Promise<void> => {
      if (!(await canEncrypt())) {
        throw new Error("This computer has no safe place for secrets, so nothing was saved.");
      }
      await writeFile(file(), await safeStorage.encryptStringAsync(JSON.stringify(value)));
    },
  };
};
