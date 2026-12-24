import { MOTIONS } from "@packages/db/scripts/motions";
import type { ScriptContent } from "@packages/db/scripts/query";
import type { Language } from "@packages/db/stories/languages";
import { keyOf, NARRATOR, type Cast } from "./cast";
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
  places: [{ description: "...", name: "bakery" }],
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
  ],
};

const rules = (language: Language): string => `Rules for the story:
- hook, text, question and options are in ${LANGUAGE_RULES[language]}. Everything else is in English.
- One thread that holds together: one situation, one or two places if possible, every line following the one before.
- ${WANTED_SECONDS.min} to ${WANTED_SECONDS.max} seconds when spoken, in ${WANTED_SHOTS.min} to ${WANTED_SHOTS.max} shots. A shot is one still picture and has 1 to 3 short lines, never none.
- A scene is one place at one time. Keep scenes short, with at most two different speakers in each, and count the narrator as one.
- speaker is the key of a character, or "${NARRATOR}". Use only the characters listed above.
- hook is a few strong words shown over the first picture.
- The last line ends on the cliffhanger. It never names the options and never asks the viewers to vote or comment.
- question is only the short question for the vote. options are ${OPTION_COUNT.min} or ${OPTION_COUNT.max} different ways the story can go on.

Rules for the pictures:
- places lists each place once, at most ${MAX_PLACES}. description shows it empty, without people, and names its fixed landmarks and where they are. Each scene uses the exact name of a place.
- time locks the time of day, the light and the weather of the scene.
- picture describes one photorealistic vertical 9:16 still: first the framing and where the camera stands, then who is where, seated or standing, facing which way, what they do and feel, and which landmark is behind them.
- In picture, call the characters by their names. Do not describe their face or clothes, because reference pictures show them.
- characters lists the keys of everyone in the picture, at most ${MAX_PEOPLE}. A speaker can also be heard without being seen.
- Keep each person on the same side of the frame during a scene, and say whether they are inside or outside a car or a room.
- No text, captions or watermarks in a picture.
- motion is how the video moves over the still: ${MOTIONS.join(", ")}.

Longest allowed texts, in characters: hook ${TEXT_LENGTHS.hook}, text ${TEXT_LENGTHS.lineText}, style ${TEXT_LENGTHS.style}, picture ${TEXT_LENGTHS.picture}, description ${TEXT_LENGTHS.placeDescription}, name ${TEXT_LENGTHS.placeName}, time ${TEXT_LENGTHS.time}, question ${TEXT_LENGTHS.question}, option ${TEXT_LENGTHS.option}. A shot has at most ${MAX_LINES} lines.`;

const ANSWER_FORM = `Answer with the complete script as one JSON object in one code block, and nothing else. Mark the code block as text (\`\`\`text), not as json. The form is:

${JSON.stringify(EXAMPLE, undefined, 2)}`;

const describeCast = (cast: Cast): string =>
  cast.size === 0
    ? `There are no characters. Tell the story with the narrator only.`
    : `Characters:\n${[...cast]
        .map(([key, { description, name, outfit }]) =>
          [`${key}: ${name}`, `Looks: ${description}`, `Wears: ${outfit}`].join("\n  "),
        )
        .join("\n")}`;

export interface StoryBrief {
  cast: Cast;
  idea: string;
  language: Language;
  title: string;
}

const describeStory = ({ cast, idea, title }: StoryBrief): string =>
  [`Title: ${title}`, `What happens:\n${idea}`, describeCast(cast)].join("\n\n");

/** Asks for a new script. */
export const writePrompt = (brief: StoryBrief): string =>
  [
    "Write the script of a short vertical video. It is made of still pictures with spoken lines, and the viewers vote on how it goes on.",
    describeStory(brief),
    rules(brief.language),
    ANSWER_FORM,
  ].join("\n\n");

const toAnswer = (cast: Cast, { hook, options, places, question, scenes }: ScriptContent): string =>
  JSON.stringify({
    hook,
    options,
    places: places.map(({ description, name }) => ({ description, name })),
    question,
    scenes: scenes.map(({ place, shots, time }) => ({
      place,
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
    `The script now:\n${toAnswer(brief.cast, script)}`,
    `Change this, and keep everything else as it is:\n${notes}`,
    ANSWER_FORM,
  ].join("\n\n");
