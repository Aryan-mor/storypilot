import type { FlowProjectPath } from "@packages/protocol/flow-project";
import type { Database } from "../database";
import { library } from "./table";

const LIBRARY_ROW = 1;

/** Undefined until the first sheet opens a project in Flow. */
export const findLibraryProject = (db: Database): FlowProjectPath | undefined =>
  db.select().from(library).get()?.flowProjectPath;

export const setLibraryProject = (db: Database, flowProjectPath: FlowProjectPath): void => {
  db.insert(library)
    .values({ flowProjectPath, id: LIBRARY_ROW })
    .onConflictDoUpdate({ set: { flowProjectPath }, target: library.id })
    .run();
};
