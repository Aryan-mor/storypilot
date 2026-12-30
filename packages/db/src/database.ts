import { drizzle } from "drizzle-orm/node-sqlite";
import { migrate } from "drizzle-orm/node-sqlite/migrator";
import { DatabaseSync } from "node:sqlite";
import { backupBeforeMultilingual } from "./backup";
import { adoptSourceLanguage } from "./posts/adopt-language";
import { adoptStoryLanguages } from "./stories/adopt-languages";

const connect = (client: DatabaseSync) => drizzle({ client });
export type Database = ReturnType<typeof connect>;

// Drizzle's own message is only the query. What SQLite said is in the cause.
const reasonOf = (error: unknown): string => {
  const reason = error instanceof Error && error.cause ? error.cause : error;
  return reason instanceof Error ? reason.message : String(reason);
};

const checkReferences = (client: DatabaseSync): void => {
  const broken = client.prepare("PRAGMA foreign_key_check").all().length;
  if (broken > 0) {
    throw new Error(`${broken} rows point to something that does not exist`);
  }
};

/** Opens the database file, creates it if needed, and brings its tables up to date. */
export const openDatabase = (file: string, migrationsFolder: string): Database => {
  // Off while tables change: replacing a table would delete every row that points to it.
  const client = new DatabaseSync(file, { enableForeignKeyConstraints: false });
  try {
    backupBeforeMultilingual(client, file, migrationsFolder);
    const db = connect(client);
    migrate(db, { migrationsFolder });
    adoptSourceLanguage(db);
    adoptStoryLanguages(db);
    checkReferences(client);
    client.exec("PRAGMA foreign_keys = ON");
    return db;
  } catch (error) {
    client.close();
    throw new Error(`The database could not be opened or updated: ${file}\n${reasonOf(error)}`, {
      cause: error,
    });
  }
};

export const closeDatabase = (db: Database): void => {
  db.$client.close();
};
