import { z } from "zod";
import type { CharacterId } from "@packages/db/characters/character-id";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { findScript, setShotVideo, type SavedShot, type Script } from "@packages/db/scripts/query";
import type { ChatMessage, ChatWriter } from "../chat/chat-writer";
import { chatOf } from "../chat/story-chat";
import { mustFindEpisode } from "../episodes/must-find-episode";
import type { Problem } from "../problem";
import { keyOf, readCast, type Cast } from "../scripts/cast";
import { SCRIPT_FIRST } from "../storyboard/storyboard";
import { describePerson } from "./person-words";
import { listSeenPeople } from "./seen-people";
import { visibleSpeakers } from "./shot-kind";
import { checkMovement } from "./take-commands";
import { MAX_MOVEMENT_LENGTH } from "./take-limits";

/** Few enough that the message and its answer fit in every chat. */
const SHOTS_IN_MESSAGE = 15;
/** Short, because each movement is one small thing. */
const WANTED_LENGTH = 200;

const NOBODY = "nobody";
const UNCLEAR = "both";

const answerSchema = z.object({
  clips: z.array(
    z.object({
      clip: z.number().int(),
      movement: z.string().trim().max(MAX_MOVEMENT_LENGTH),
      speaker: z.string().trim().default(""),
    }),
  ),
});

/** What makes a movement work, for the app's writer and for an agent that writes it itself. */
export const MOVEMENT_RULES = `- One small, named movement for each clip, such as a slow blink, a glance to the side, a quiet breath, fingers that tighten, a small tilt of the head, or hair and cloth in a light breeze.
- Say first how the people stay in the picture, then what moves. For example: "She stays at the window with one hand on the glass, blinks slowly, and her fingers press the glass a little harder."
- Nobody turns around, enters, leaves, stands up, sits down, walks or comes closer. Somebody who is seen from behind stays that way. A bigger movement changes the face.
- Ask only for what the picture shows. When its words tell a bigger action, such as somebody who walks in, take the one moment that is drawn and keep it almost still.
- The video model knows no names. Write he, she or they, and with several people how each one looks, such as "the man in the grey coat".
- Leave out what is said, lips, speaking, sound and the camera, because the app adds them. Avoid broad smiles or pressed lips on talking shots so the mouth can articulate clearly.
- In a picture without people, only light, air, water, smoke, leaves or cloth that it shows can move.
- A child does only calm, ordinary things that children do.
- Write in English, at most ${String(WANTED_LENGTH)} characters.`;

const SPEAKER_RULES = `- speaker says whose speaking lips the viewer sees. Choose only from the keys that stand after "Speaks and is in the picture".
- Write "${NOBODY}" when the face of the one who speaks cannot be seen: from behind, turned away, hidden, or very small in the picture.
- Write "${UNCLEAR}" when two or more of them can be seen speaking.
- When you are not sure, choose the one who speaks.`;

interface Clip {
  number: number;
  shot: SavedShot;
}

const describeClip = (
  db: Database,
  episodeId: EpisodeId,
  { cast, script }: { cast: Cast; script: Script },
  { number, shot }: Clip,
): string => {
  const people = listSeenPeople(db, episodeId, script, shot).map((person, index) => {
    const id = shot.characters[index]?.id ?? null;
    const { look } = describePerson(person, true);
    return `${keyOf(cast, id)} ${cast.get(keyOf(cast, id))?.name ?? ""} (${look})`;
  });
  const speakers = visibleSpeakers(shot).map((id) => keyOf(cast, id));
  return [
    `Clip ${String(number)}`,
    `Picture: ${shot.picture}`,
    ...(people.length > 0 ? [`People: ${people.join("; ")}`] : []),
    `Speaks and is in the picture: ${speakers.join(", ") || NOBODY}`,
  ].join("\n");
};

const FORM = `Answer with one JSON object in one code block and nothing else. Mark the code block as text (\`\`\`text), not as json. The form is:

{"clips":[{"clip":1,"movement":"...","speaker":"c1"}]}`;

const movementPrompt = (clips: readonly string[]): string =>
  [
    "Plan the movement of short video clips. Each clip starts with one finished picture, and a video model lets it move for a few seconds. The smaller the movement, the better the faces stay the same.",
    `Rules for movement:\n${MOVEMENT_RULES}`,
    `Rules for speaker:\n${SPEAKER_RULES}`,
    ...clips,
    `Give an entry for every clip, with its number.\n${FORM}`,
  ].join("\n\n");

const readAnswer = (answer: string): z.output<typeof answerSchema>["clips"] => {
  let value: unknown;
  try {
    value = JSON.parse(answer);
  } catch {
    throw new Error("The answer is cut off or not valid JSON. Ask again.");
  }
  const parsed = answerSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`The movements cannot be used. ${z.prettifyError(parsed.error)}`);
  }
  return parsed.data.clips;
};

/** Undefined for an answer that names nobody of the shot, and then the lines go on deciding. */
const readSpeaker = (
  cast: Cast,
  shot: SavedShot,
  key: string,
): { speaker: CharacterId | null } | undefined => {
  if (key === NOBODY) {
    return { speaker: null };
  }
  const id = cast.get(key)?.id;
  return id !== undefined && visibleSpeakers(shot).includes(id) ? { speaker: id } : undefined;
};

/** Empty when the words do not fit a child in the picture, so the quiet default is used there. */
const safeMovement = (
  db: Database,
  episodeId: EpisodeId,
  shot: SavedShot,
  movement: string,
): string => {
  try {
    checkMovement(db, { episodeId, shot }, movement);
    return movement;
  } catch {
    return "";
  }
};

const listClips = (script: Script): Clip[] =>
  script.scenes
    .flatMap(({ shots }) => shots)
    .map((shot, index) => ({ number: index + 1, shot }))
    .filter(({ shot }) => !shot.usesPicture && shot.movement === "");

/**
 * Has the chat write the movement of every shot that has none, and say who is seen speaking there.
 * What the user decided about the speaker stays.
 */
export const writeMovements = (
  { chat, db }: { chat: ChatWriter; db: Database },
  episodeId: EpisodeId,
): Problem | { ok: true } => {
  const episode = mustFindEpisode(db, episodeId);
  const script = findScript(db, episodeId);
  if (!script?.approvedAt) {
    throw new Error(SCRIPT_FIRST);
  }
  const all = listClips(script);
  const cast = readCast(db, episodeId);

  const save = (clips: readonly Clip[], answer: string): void => {
    if (findScript(db, episodeId)?.id !== script.id) {
      throw new Error("The script has changed. Write the movements again");
    }
    const entries = new Map(readAnswer(answer).map((entry) => [entry.clip, entry]));
    if (clips.some(({ number }) => !entries.has(number))) {
      throw new Error("The answer does not have a movement for every shot");
    }
    db.transaction((tx) => {
      for (const { number, shot } of clips) {
        const { movement = "", speaker = "" } = entries.get(number) ?? {};
        const seen = shot.onScreen?.by === "person" ? undefined : readSpeaker(cast, shot, speaker);
        setShotVideo(tx, shot.id, {
          movement: safeMovement(db, episodeId, shot, movement),
          ...(seen ? { onScreen: { by: "movements", ...seen } } : {}),
        });
      }
    });
  };

  const messageFor = (start: number): ChatMessage => {
    const clips = all.slice(start, start + SHOTS_IN_MESSAGE);
    const next = start + SHOTS_IN_MESSAGE;
    return {
      ...(start > 0 ? { failurePrefix: `The first ${String(start)} movements are saved. ` } : {}),
      onAnswer: (answer) => {
        save(clips, answer);
        return next < all.length ? messageFor(next) : undefined;
      },
      prompt: movementPrompt(
        clips.map((clip) => describeClip(db, episodeId, { cast, script }, clip)),
      ),
      subject: "movements",
      target: chatOf(db, episode),
    };
  };

  if (all.length === 0) {
    throw new Error("Every shot has a movement. Clear one to have it written again");
  }
  return chat.send(messageFor(0));
};
