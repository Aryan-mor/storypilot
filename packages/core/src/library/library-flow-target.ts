import type { Database } from "@packages/db/database";
import { findLibraryProject, setLibraryProject } from "@packages/db/library/query";
import { NEW_FLOW_PROJECT } from "@packages/protocol/flow-project";
import type { FlowTarget } from "../stories/flow-target";

/** The Flow project of the library, because a character can exist before any story. */
export const libraryFlowTarget = (db: Database): FlowTarget => ({
  onOpened: (path) => {
    setLibraryProject(db, path);
  },
  project: findLibraryProject(db) ?? NEW_FLOW_PROJECT,
});
