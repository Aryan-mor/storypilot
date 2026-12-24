import type { Database } from "@packages/db/database";
import { findStory, setFlowProject } from "@packages/db/stories/query";
import type { StoryId } from "@packages/db/stories/story-id";
import {
  NEW_FLOW_PROJECT,
  type FlowProjectChoice,
  type FlowProjectPath,
} from "@packages/protocol/flow-project";
import { STORY_GONE } from "../problem";

/** The Flow project in which a picture is made. */
export interface FlowTarget {
  /** Runs with the project that Flow really opened, which can be another one than asked for. */
  onOpened: (path: FlowProjectPath) => void;
  project: FlowProjectChoice;
}

/** The story's own Flow project. The first picture makes it, and the story remembers it. */
export const storyFlowTarget = (db: Database, id: StoryId): FlowTarget => {
  const story = findStory(db, id);
  if (!story) {
    throw new Error(STORY_GONE);
  }
  return {
    onOpened: (path) => {
      setFlowProject(db, id, path);
    },
    project: story.flowProjectPath ?? NEW_FLOW_PROJECT,
  };
};
