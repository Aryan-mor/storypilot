import type { Database } from "@packages/db/database";
import type { FlowProjectPath } from "@packages/db/stories/google-paths";
import { setFlowProject } from "@packages/db/stories/query";
import type { StoryId } from "@packages/db/stories/story-id";
import { mustFindStory } from "./must-find-story";

/** The project in which a picture is made, for a source that keeps projects. */
export interface PictureProject {
  /** Stays the same, so that a source can find its project again. */
  name: string;
  /** Runs with the project that was really opened, which can be another one than the saved one. */
  onOpened: (path: FlowProjectPath) => void;
  /** Null until the first picture makes one. */
  saved: FlowProjectPath | null;
}

/** The story's own project. The first picture makes it, and the story remembers it. */
export const storyPictureProject = (db: Database, id: StoryId): PictureProject => {
  const { flowProjectPath } = mustFindStory(db, id);
  return {
    name: `storypilot-story-${id}`,
    onOpened: (path) => {
      setFlowProject(db, id, path);
    },
    saved: flowProjectPath,
  };
};
