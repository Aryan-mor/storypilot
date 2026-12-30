import type { Database } from "@packages/db/database";
import { findLibraryProject, setLibraryProject } from "@packages/db/library/query";
import type { PictureProject } from "../stories/picture-project";

/** The project of the library, because a character can exist before any story. */
export const libraryPictureProject = (db: Database): PictureProject => ({
  name: "storypilot-library",
  onOpened: (path) => {
    setLibraryProject(db, path);
  },
  saved: findLibraryProject(db) ?? null,
});
