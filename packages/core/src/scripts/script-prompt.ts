import type { Language } from "@packages/db/episodes/languages";
import { MOTIONS } from "@packages/db/scripts/motions";
import type { ScriptContent } from "@packages/db/scripts/query";
import { keyOf, NARRATOR, type Cast } from "./cast";
import { placeKeyOf, type KnownPlaces } from "./known-places";
import {
  MAX_LINES,
  MAX_PEOPLE,
  MAX_PLACES,
  OPTION_COUNT,
  TEXT_LENGTHS,
  WANTED_SECONDS,
  WANTED_SHOTS,
} from "./script-limits";

const LANGUAGE_RULES = {
  en: "natural spoken English, never literary",
  fa: "colloquial spoken Persian (محاوره‌ای), never literary",
} as const satisfies Record<Language, string>;

const EXAMPLE = {
  hook: "...",
  options: ["...", "..."],
  places: [
    { description: "...", name: "bakery" },
    { changedFrom: "bakery", description: "...", name: "bakery after the fire" },
  ],
  question: "...",
  scenes: [
    {
      place: "bakery",
      shots: [
        {
          characters: ["c1"],
          lines: [{ speaker: "c1", style: "quiet, surprised", text: "..." }],
          motion: "push_in",
          picture: "...",
        },
      ],
      time: "early morning, soft light from the window",
    },
    {
      place: "bakery after the fire",
      shots: [
        {
          characters: ["c1"],
          lines: [{ speaker: "narrator", style: "low", text: "..." }],
          motion: "static",
          picture: "...",
        },
      ],
      time: "the same morning, smoke in the light",
    },
  ],
};

const rules = (language: Language): string => `Rules for the story:
- hook, text, question and options are in ${LANGUAGE_RULES[language]}. Everything else is in English.
- One thread that holds together: one situation, one or two places if possible (a changed place does not count), every line following the one before.
- ${WANTED_SECONDS.min} to ${WANTED_SECONDS.max} seconds when spoken, in ${WANTED_SHOTS.min} to ${WANTED_SHOTS.max} shots. A shot is one still picture and has 1 to 3 short lines, never none.
- A scene is one place at one time. Keep scenes short, with at most two different speakers in each, and count the narrator as one.
- speaker is the key of a character, or "${NARRATOR}". Use only the characters listed above.
- hook is a few strong words shown over the first picture.
- The last line ends on the cliffhanger. It never names the options and never asks the viewers to vote or comment.
- question is only the short question for the vote. options are ${OPTION_COUNT.min} or ${OPTION_COUNT.max} different ways the story can go on.

Rules for the pictures:
- Every picture is drawn alone, by an image model that remembers nothing. It gets only the text of that picture, the reference pictures of its people and the picture of its place.
- Places that are listed above exist already and have pictures. When a scene fits one, use its key, such as "p1", as the place of the scene or in changedFrom. Leave it out of places, and do not add a similar place. What stands there stays as described.
- places lists each new place once, and a changed place as a place of its own, at most ${MAX_PLACES} together. description shows it without people, and names its fixed landmarks and where they are. Vehicles and other important things that stand there from the start belong in it, each with its colour and kind, where it stands and which way it faces. Each scene uses the exact name of a new place or the key of an existing one.
- When something happens that changes a place for good, such as a crash, a broken window or a mess, add a new place after it in the list, with "changedFrom": the exact name or key of the place it changed. Its description says what is there now: every vehicle or important thing with its colour and kind, where it stands, which way it faces, and the damage. Start a new scene where the change happens, and use the newest place from then on. Leave changedFrom out for every other place. An example may show a changed place, but add one only when something really changes.
- Name each vehicle or important thing with the same colour and words in every description and picture.
- time locks the time of day, the light and the weather of the scene.
- picture describes one photorealistic vertical 9:16 still: first the framing and where the camera stands, then who is where, seated or standing, facing which way, what they do and feel, and which landmark is behind them.
- In picture, call the characters by their names. Do not describe their face or clothes, because reference pictures show them.
- characters lists the keys of everyone in the picture, at most ${MAX_PEOPLE}. A speaker can also be heard without being seen.
- Keep each person on the same side of the frame during a scene, and say whether they are inside or outside a car or a room.
- The camera always looks at a place from the same side, never back from the far end. Things stay where the description of the place puts them.
- No text, captions or watermarks in a picture.
- motion is how the video moves over the still: ${MOTIONS.join(", ")}.

Longest allowed texts, in characters: hook ${TEXT_LENGTHS.hook}, text ${TEXT_LENGTHS.lineText}, style ${TEXT_LENGTHS.style}, picture ${TEXT_LENGTHS.picture}, description ${TEXT_LENGTHS.placeDescription}, name ${TEXT_LENGTHS.placeName}, time ${TEXT_LENGTHS.time}, question ${TEXT_LENGTHS.question}, option ${TEXT_LENGTHS.option}. A shot has at most ${MAX_LINES} lines.`;

const CHECKS = `Before you answer, read the whole script three times and fix every problem you find.

As the writer:
- Each shot follows from the one before. Nothing happens without a cause, and nobody knows or holds something that no earlier shot explains.
- Each spoken line fits what its picture shows.
- Each option leads the story a different way.

As the director:
- Every event that the story depends on is visible in a picture, not only told in a line.
- Whatever stands in a place from the start is in the description of that place. Every lasting change has its own changed place, used from then on.
- Read the pictures of each scene in order: people, doors, things in hands and damage stay as the shot before left them, unless something visibly changes them.
- Every picture says where each important thing that it shows is, which way it faces and its damage, in the same words as the place. This also counts for what is seen through a window.

As the camera operator:
- Each picture can be understood without the others: the framing, where the camera stands, and what is on the left and right of the frame. Left and right are always those of the viewer.
- The camera stays on the same side of the place as in its description, and shows only what can be seen from there.
- Each picture is one frozen moment that fits a tall 9:16 frame, with no movement from one state to another.`;

const ANSWER_START =
  "Answer with the complete script as one JSON object in one code block, and nothing else. Mark the code block as text (```text), not as json.";

const ANSWER_FORM = `${ANSWER_START} The form is:

${JSON.stringify(EXAMPLE, undefined, 2)}`;

const describeCast = (cast: Cast): string =>
  cast.size === 0
    ? `There are no characters. Tell the story with the narrator only.`
    : `Characters:\n${[...cast]
        .map(([key, { description, name, outfit }]) =>
          [`${key}: ${name}`, `Looks: ${description}`, `Wears: ${outfit}`].join("\n  "),
        )
        .join("\n")}`;

const describePlaces = (places: KnownPlaces): string[] =>
  places.size === 0
    ? []
    : [
        `Places that exist already:\n${[...places]
          .map(([key, { description, name }]) => `${key}: ${name}\n  ${description}`)
          .join("\n")}`,
      ];

export interface StoryBrief {
  cast: Cast;
  episodeNumber: number;
  idea: string;
  language: Language;
  places: KnownPlaces;
  title: string;
}

const describeStory = ({ cast, episodeNumber, idea, places, title }: StoryBrief): string =>
  [
    `Title: ${title}\nEpisode: ${episodeNumber}`,
    `What happens:\n${idea}`,
    describeCast(cast),
    ...describePlaces(places),
  ].join("\n\n");

/** Asks for a new script. */
export const writePrompt = (brief: StoryBrief): string =>
  [
    "Write the script of a short vertical video. It is made of still pictures with spoken lines, and the viewers vote on how it goes on.",
    describeStory(brief),
    rules(brief.language),
    CHECKS,
    ANSWER_FORM,
  ].join("\n\n");

const toAnswer = (
  { cast, places: known }: StoryBrief,
  { hook, options, places, question, scenes }: ScriptContent,
): string =>
  JSON.stringify({
    hook,
    options,
    places: places
      .filter(({ placeId }) => !placeId)
      .map(({ changedFrom, description, name }) => ({
        ...(changedFrom ? { changedFrom: placeKeyOf(known, changedFrom) } : {}),
        description,
        name,
      })),
    question,
    scenes: scenes.map(({ place, shots, time }) => ({
      place: placeKeyOf(known, place),
      shots: shots.map(({ characters, lines, motion, picture }) => ({
        characters: characters.map((id) => keyOf(cast, id)),
        lines: lines.map(({ speaker, style, text }) => ({
          speaker: keyOf(cast, speaker),
          style,
          text,
        })),
        motion,
        picture,
      })),
      time,
    })),
  });

/** Asks for changes. It repeats everything, because the old chat can be gone. */
export const changePrompt = (brief: StoryBrief, script: ScriptContent, notes: string): string =>
  [
    "Change the script of a short vertical video. It is made of still pictures with spoken lines, and the viewers vote on how it goes on.",
    describeStory(brief),
    rules(brief.language),
    `The script now:\n${toAnswer(brief, script)}`,
    `Change this, and keep everything else as it is:\n${notes}`,
    `${ANSWER_START} Use the same form as the script now.`,
  ].join("\n\n");

/**
 * Asks Gemini to check what it just wrote in this chat, before pictures are made from it. `notes`
 * are the changes that the user asked for. The script is not repeated, because a long one would not
 * fit in one message.
 */
export const reviewPrompt = (notes?: string): string =>
  [
    "Check the script that you just wrote, before its pictures are made. The story and the rules are the ones in my message before.",
    ...(notes ? [`I asked for these changes, and they win over the checks:\n${notes}`] : []),
    CHECKS,
    "Copy every text that has no problem word for word, because its picture may exist already. Change only what breaks a rule or a check. When nothing does, answer with the script as it is.",
    `${ANSWER_START} Use the same form as before.`,
  ].join("\n\n");
