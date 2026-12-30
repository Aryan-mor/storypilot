import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { PictureName } from "@packages/db/pictures/picture-name";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { oneLine } from "../pictures/one-line";
import { mustFindStory } from "../stories/must-find-story";
import { NO_TEXT_LINE } from "../storyboard/prompts";
import { readStoryboard } from "../storyboard/storyboard";

/**
 * The approved sheets of the episode's characters and looks, and the approved pictures of its
 * places: the same pictures that the storyboard uses as references for its shots.
 */
export const coverReferences = (db: Database, episodeId: EpisodeId): PictureName[] => {
  const { people, places } = readStoryboard(db, episodeId);
  const pictures = [...people, ...places].flatMap(({ picture }) => (picture ? [picture] : []));
  return [...new Set(pictures)];
};

/** No letters anywhere: StoryPilot draws the title, the episode label and the hook itself, later. */
export const NO_COVER_TEXT_LINE =
  "No text, no letters, no title, no captions, and no watermark anywhere in the picture.";

/** What is asked of the picture service for the background of an episode's cover. */
export const coverPrompt = (db: Database, episodeId: EpisodeId): string => {
  const { storyId } = mustFindEpisode(db, episodeId);
  const { title } = mustFindStory(db, storyId);
  const referenceCount = coverReferences(db, episodeId).length;
  const lastImage = referenceCount > 1 ? `Image 1 to Image ${String(referenceCount)}` : "Image 1";
  const references =
    referenceCount > 0
      ? `Reference images: ${lastImage} show the characters and places of this story, for their look only.`
      : "";
  return oneLine([
    `A striking, poster-like key image for one episode of the story "${title}".`,
    "Dramatic composition, framing and lighting that capture its most striking moment, filling a tall 9:16 frame.",
    references,
    NO_COVER_TEXT_LINE,
    NO_TEXT_LINE,
  ]);
};
