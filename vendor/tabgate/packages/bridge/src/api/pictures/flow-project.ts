import { z } from "zod";
import { flowProjectPathSchema, type FlowProjectPath } from "@packages/protocol/flow-project";
import { readJsonFile, writeJsonFile } from "../../json-file";

/** The one Flow project that all pictures of the API go into. */
export interface FlowProjectStore {
  read: () => FlowProjectPath | undefined;
  write: (path: FlowProjectPath) => void;
}

const fileSchema = z.object({ path: flowProjectPathSchema });

/** Keeps the project in a JSON file. Without a readable one, Flow gets a new project. */
export const createFlowProjectFile = (file: string): FlowProjectStore => ({
  read: () => {
    try {
      return readJsonFile(file, fileSchema)?.path;
    } catch {
      return undefined;
    }
  },
  write: (path) => {
    writeJsonFile(file, { path });
  },
});

/** Remembers the project while the server runs, also when it cannot be saved. */
export const rememberFlowProject = (store?: FlowProjectStore): FlowProjectStore => {
  let current = store?.read();
  return {
    read: () => current,
    write: (path) => {
      current = path;
      try {
        store?.write(path);
      } catch {
        // Only a restart forgets it, and then Flow gets a new project.
      }
    },
  };
};
