import { z } from "zod";
import { characterIdSchema } from "@packages/db/characters/character-id";
import { listCast } from "@packages/db/characters/query";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { languageName, languageSchema, type Language } from "@packages/db/episodes/languages";
import { setEpisodeVisuals } from "@packages/db/episodes/query";
import { VISUALS } from "@packages/db/episodes/visuals";
import { setShotVideo } from "@packages/db/scripts/query";
import { shotIdSchema } from "@packages/db/scripts/script-id";
import { SPEECH_MODES } from "@packages/db/stories/speech-modes";
import { listSpeech, saveSpeech, type LanguageSpeech } from "@packages/db/stories/speech-query";
import { storyIdSchema } from "@packages/db/stories/story-id";
import { defineCommand } from "../define-command";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { mustFindStory } from "../stories/must-find-story";
import { LANGUAGE_NOT_IN_STORY, storyOfEpisode } from "../stories/story-languages";
import { checkChildWords } from "../worlds/child-safety";
import { mustFindWorld } from "../worlds/must-find-world";
import { subjectOf } from "../worlds/subject-of";
import { mustFindShot, type FoundShot } from "./find-shot";
import { visibleSpeakers } from "./shot-kind";
import { MAX_MOVEMENT_LENGTH } from "./take-limits";

/** Not the id of a character: what else can be said about who is seen speaking. */
const NOBODY = "nobody";
const AS_WRITTEN = "script";

const KEEPS = "Keeps script approval, pictures and shot ids intact.";

type Db = Parameters<typeof mustFindShot>[0];

/** A video of a child gets the same check of its words as a picture. */
export const checkMovement = (
  db: Db,
  { episodeId, shot }: Pick<FoundShot, "episodeId" | "shot">,
  movement: string,
): void => {
  const world = mustFindWorld(db, storyOfEpisode(db, episodeId).world);
  const inPicture = new Set(shot.characters.map(({ id }) => id));
  const hasChild = listCast(db, episodeId).some(
    ({ id, kind }) => inPicture.has(id) && subjectOf(world, kind) === "child",
  );
  if (hasChild) {
    checkChildWords(movement);
  }
};

const mustFindSpeech = (all: readonly LanguageSpeech[], language: Language): LanguageSpeech => {
  const speech = all.find((candidate) => candidate.language === language);
  if (!speech) {
    throw new Error(LANGUAGE_NOT_IN_STORY(language));
  }
  return speech;
};

/** A language is heard in its own videos before another one can be shown over it. */
const checkSpokenIn = (all: readonly LanguageSpeech[], { language, spokenIn }: LanguageSpeech) => {
  if (language === spokenIn) {
    return;
  }
  const isHeard = mustFindSpeech(all, spokenIn).spokenIn === spokenIn;
  const isUnderAnother = all.some(
    (speech) => speech.language !== language && speech.spokenIn === language,
  );
  if (!isHeard || isUnderAnother) {
    throw new Error(
      `${languageName(language)} cannot be shown over ${languageName(spokenIn)}, because one of them already belongs to another such pair`,
    );
  }
};

export const TAKE_COMMANDS = {
  "episodes.setVisuals": defineCommand({
    description:
      "Choose what an episode is made of: pictures (the approved pictures with a moving camera) or video (a short video of each shot, made on this computer from its picture). Choose video before the script is written, because it needs shorter shots with one visible speaker each. Nothing that exists is deleted.",
    effect: "write",
    input: z.object({ id: episodeIdSchema, visuals: z.enum(VISUALS) }),
    run: ({ db }, { id, visuals }) => {
      mustFindEpisode(db, id);
      setEpisodeVisuals(db, id, visuals);
      return { id, visuals };
    },
  }),
  "scripts.setShotMovement": defineCommand({
    description: `Set the small movement that the video of a shot shows, in English. One small named movement works, such as a blink, a glance, a breath or a hand that tightens. Bigger ones, such as turning around, walking or standing up, change the face. Ask only for what the picture shows, and leave out what is said. Empty means a quiet default. A new movement needs a new video. ${KEEPS}`,
    effect: "write",
    input: z.object({
      movement: z.string().trim().max(MAX_MOVEMENT_LENGTH),
      shotId: shotIdSchema,
    }),
    run: ({ db }, { movement, shotId }) => {
      checkMovement(db, mustFindShot(db, shotId), movement);
      setShotVideo(db, shotId, { movement });
      return { movement, shotId };
    },
  }),
  "scripts.setShotSpeaker": defineCommand({
    description: `Say who is seen speaking in the video of a shot: the id of a character that is in the picture and has a line there, "${NOBODY}" when nobody's lips move (seen from behind, very small, or only heard), or "${AS_WRITTEN}" to follow the script again. With somebody speaking, each spoken language needs its own video. With "${NOBODY}" all languages share one. ${KEEPS}`,
    effect: "write",
    input: z.object({
      shotId: shotIdSchema,
      speaker: z.union([characterIdSchema, z.literal(NOBODY), z.literal(AS_WRITTEN)]),
    }),
    run: ({ db }, { shotId, speaker }) => {
      const { shot } = mustFindShot(db, shotId);
      if (speaker === AS_WRITTEN) {
        setShotVideo(db, shotId, { onScreen: null });
      } else if (speaker === NOBODY) {
        setShotVideo(db, shotId, { onScreen: { by: "person", speaker: null } });
      } else {
        if (!visibleSpeakers(shot).includes(speaker)) {
          throw new Error(
            "This character is not in the picture of the shot, or says nothing there",
          );
        }
        setShotVideo(db, shotId, { onScreen: { by: "person", speaker } });
      }
      return { shotId, speaker };
    },
  }),
  "scripts.setShotVisual": defineCommand({
    description: `Choose what one shot of a video episode shows: video, or its picture with a moving camera. Use the picture when no video of the shot is good. ${KEEPS}`,
    effect: "write",
    input: z.object({
      shotId: shotIdSchema,
      visual: z.enum(["picture", "video"]),
    }),
    run: ({ db }, { shotId, visual }) => {
      mustFindShot(db, shotId);
      setShotVideo(db, shotId, { usesPicture: visual === "picture" });
      return { shotId, visual };
    },
  }),
  "stories.getSpeech": defineCommand({
    description:
      "Read how characters speak in the videos of a story, one entry for each of its languages. mode is model (the video model speaks by itself) or recording (the lips follow the approved recording). spokenIn is the language that is heard; another one than language shows that language only as subtitles.",
    effect: "read",
    input: z.object({ id: storyIdSchema }),
    run: ({ db }, { id }) => listSpeech(db, id, mustFindStory(db, id).languages),
  }),
  "stories.setSpeech": defineCommand({
    description:
      "Set how characters speak in the videos of one language of a story. mode is model (the video model speaks by itself, good for English) or recording (the lips follow the approved recording, good for every language). spokenIn is the language that is heard, for example en to show Persian only as subtitles over English speech. Give what changes. Videos of the other way are kept.",
    effect: "write",
    input: z
      .object({
        id: storyIdSchema,
        language: languageSchema,
        mode: z.enum(SPEECH_MODES).optional(),
        spokenIn: languageSchema.optional(),
      })
      .refine(
        ({ mode, spokenIn }) => mode !== undefined || spokenIn !== undefined,
        "Give mode or spokenIn",
      ),
    run: ({ db }, { id, language, ...change }) => {
      const { languages } = mustFindStory(db, id);
      const all = listSpeech(db, id, languages);
      const before = mustFindSpeech(all, language);
      const next = {
        language,
        mode: change.mode ?? before.mode,
        spokenIn: change.spokenIn ?? before.spokenIn,
      };
      checkSpokenIn(all, next);
      saveSpeech(db, id, next);
      return listSpeech(db, id, languages);
    },
  }),
};
