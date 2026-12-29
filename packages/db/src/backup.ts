import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

const MULTILINGUAL = "_multilingual";
const JOURNAL = "__drizzle_migrations";

const multilingualFolder = (migrationsFolder: string): string | undefined =>
  readdirSync(migrationsFolder)
    .toSorted()
    .find((name) => name.endsWith(MULTILINGUAL));

const journalExists = (client: DatabaseSync): boolean =>
  client.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(JOURNAL) !==
  undefined;

const journalHasName = (client: DatabaseSync): boolean =>
  client.prepare(`SELECT 1 FROM pragma_table_info('${JOURNAL}') WHERE name = 'name'`).get() !==
  undefined;

/** True when this database still has to run the multilingual migration. */
export const isMultilingualPending = (client: DatabaseSync, migrationsFolder: string): boolean => {
  const folder = multilingualFolder(migrationsFolder);
  if (!folder || !journalExists(client)) {
    return false;
  }
  if (!journalHasName(client)) {
    return true;
  }
  return client.prepare(`SELECT 1 FROM ${JOURNAL} WHERE name = ?`).get(folder) === undefined;
};

const isNewOrEmpty = (file: string): boolean => {
  if (file === ":memory:") {
    return true;
  }
  if (!existsSync(file)) {
    return true;
  }
  return statSync(file).size === 0;
};

const sqlPath = (file: string): string => file.replaceAll("\\", "/").replaceAll("'", "''");

/**
 * A consistent copy of the database from before the multilingual migration. Keeps an earlier
 * snapshot, and fails closed so a half-migrated file is never the only copy.
 */
export const backupBeforeMultilingual = (
  client: DatabaseSync,
  file: string,
  migrationsFolder: string,
): void => {
  if (isNewOrEmpty(file) || !isMultilingualPending(client, migrationsFolder)) {
    return;
  }
  const backup = `${file}.before-multilingual`;
  if (existsSync(backup) && statSync(backup).isFile()) {
    return;
  }
  client.exec(`VACUUM INTO '${sqlPath(path.resolve(backup))}'`);
};
