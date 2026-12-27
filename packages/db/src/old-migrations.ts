import { cpSync, readdirSync } from "node:fs";
import path from "node:path";

const MIGRATIONS = path.resolve(import.meta.dirname, "../migrations");

/** For tests: copies the migrations that came before the one whose name ends like this. */
export const copyMigrationsBefore = (folder: string, ending: string): string => {
  const target = path.join(folder, "migrations");
  const names = readdirSync(MIGRATIONS).toSorted();
  const old = names.slice(
    0,
    names.findIndex((name) => name.endsWith(ending)),
  );
  for (const name of old) {
    cpSync(path.join(MIGRATIONS, name), path.join(target, name), { recursive: true });
  }
  return target;
};
