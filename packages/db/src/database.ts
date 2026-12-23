import { drizzle } from "drizzle-orm/node-sqlite";
import { migrate } from "drizzle-orm/node-sqlite/migrator";
import { DatabaseSync } from "node:sqlite";

const connect = (client: DatabaseSync) => drizzle({ client });
export type Database = ReturnType<typeof connect>;

// Drizzle's own message is only the query. What SQLite said is in the cause.
const reasonOf = (error: unknown): string => {
  const reason = error instanceof Error && error.cause ? error.cause : error;
  return reason instanceof Error ? reason.message : String(reason);
};

/** Opens the database file, creates it if needed, and brings its tables up to date. */
export const openDatabase = (file: string, migrationsFolder: string): Database => {
  const client = new DatabaseSync(file);
  try {
    const db = connect(client);
    migrate(db, { migrationsFolder });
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
