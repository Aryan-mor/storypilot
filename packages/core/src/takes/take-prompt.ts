import { languageName, type Language } from "@packages/db/episodes/languages";
import type { SavedShot } from "@packages/db/scripts/query";
import type { Framing } from "@packages/db/scripts/style-enums";
import type { SpeechMode } from "@packages/db/stories/speech-modes";
import { oneLine } from "../pictures/one-line";
import type { World } from "../worlds/world";
import { describePerson, type PersonWords, type SeenPerson } from "./person-words";

/** What the one who is seen speaking says. */
export interface Speech {
  /** Others are heard in the same video, so the lips also have to stay still. */
  hasOtherVoices: boolean;
  language: Language;
  lines: readonly { style: string; text: string }[];
  mode: SpeechMode;
  /** The place of the speaker among the people of the shot. */
  speaker: number;
}

export interface TakeWords {
  /** In the order of the shot. */
  people: readonly SeenPerson[];
  shot: Pick<SavedShot, "framing" | "motion" | "movement" | "picture">;
  /** Left out when nobody is seen speaking. */
  speech?: Speech | undefined;
  time: string;
  world: World;
}

const FRAMING_WORDS: Record<Exclude<Framing, "wide">, string> = {
  closeup: "close-up",
  insert: "extreme close-up",
  medium: "medium shot",
};
const SAID_FRAMING =
  /\b(?:extreme close-up|medium close-up|close-up|medium[- ]wide|medium full|full|medium|wide|long)\b/i;
const SHOWS_WHOLE_PEOPLE = /wide|full|long/;

const firstUpper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const sentence = (text: string): string => {
  const trimmed = text.trim();
  if (trimmed === "") {
    return "";
  }
  return firstUpper(/[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`);
};

/** A crop of the picture decides, and then what the words of the picture say. */
const framingOf = ({ framing, picture }: TakeWords["shot"]): string => {
  if (framing !== "wide") {
    return FRAMING_WORDS[framing];
  }
  const said = SAID_FRAMING.exec(picture)?.[0].toLowerCase();
  if (said === undefined) {
    return "shot";
  }
  return said.endsWith("close-up") ? said : `${said} shot`;
};

const isFromBehind = ({ picture }: TakeWords["shot"]): boolean => /\bfrom behind\b/i.test(picture);

/** The listener is seen from behind in the foreground, and only the speaker shows a face. */
const isOverShoulder = ({ picture }: TakeWords["shot"]): boolean =>
  /\bover[- ]the[- ]shoulder\b|\bOTS\b/i.test(picture);

const viewOf = (shot: TakeWords["shot"]): string => {
  if (isFromBehind(shot)) {
    return ", seen from behind";
  }
  return /\bfrom (?:high )?above\b/i.test(shot.picture) ? ", seen from above" : "";
};

const sceneOf = (shot: TakeWords["shot"], people: readonly PersonWords[]): string => {
  const who =
    people.length === 0 ? "without people" : `of ${people.map(({ look }) => look).join(", and ")}`;
  return sentence(`${framingOf(shot)} ${who}${viewOf(shot)}`);
};

const overShoulderOf = (people: readonly PersonWords[], speaker: number): string => {
  const [listener, ...others] = people.filter((_person, index) => index !== speaker);
  const speaking = people[speaker];
  if (!speaking || !listener) {
    return "";
  }
  const listeners = [listener, ...others].map(({ look }) => look).join(", and ");
  return sentence(
    `Over-the-shoulder shot of ${speaking.look} who faces the camera, with the back of ${listeners} in the foreground, seen from behind with no face visible`,
  );
};

const CAMERA_LOCKED = "Locked-off camera.";
const CAMERA_PUSH = "One very slow push-in.";

export const cameraOf = ({ motion }: Pick<SavedShot, "motion">): string =>
  motion === "push_in" ? CAMERA_PUSH : CAMERA_LOCKED;

/** What moves while nobody has written a movement. */
const quietMovement = (people: readonly PersonWords[]): string => {
  const [person, second] = people;
  if (!person) {
    return "Only light and air move a little.";
  }
  if (second) {
    return "They blink slowly, breathe quietly and nod very slightly.";
  }
  return person.pronoun === "they"
    ? "They blink slowly and take one quiet breath."
    : sentence(`${person.pronoun} blinks slowly and takes one quiet breath`);
};

const stayLines = (shot: TakeWords["shot"], people: readonly PersonWords[]): string[] => {
  if (people.length === 0) {
    return [];
  }
  return [
    ...(isFromBehind(shot) || isOverShoulder(shot) ? ["Nobody turns around."] : []),
    ...(SHOWS_WHOLE_PEOPLE.test(framingOf(shot)) ? ["Everybody stays where they are."] : []),
  ];
};

const stillLips = (people: readonly PersonWords[]): string[] => {
  const [person, second] = people;
  if (!person) {
    return [];
  }
  return [
    second
      ? "Nobody speaks, all lips stay closed."
      : `Nobody speaks, ${person.possessive} lips stay still.`,
  ];
};

/** Only as many words as it takes to tell the speaker from the others. */
const nameSpeaker = (people: readonly PersonWords[], speaker: PersonWords): string => {
  const alike = people.filter(({ noun }) => noun === speaker.noun);
  const isClear = alike.length === 1 || speaker.traits === "";
  return `The ${speaker.noun}${isClear ? "" : ` with ${speaker.traits}`}`;
};

/** The model invents its own words when the prompt does not hold them. */
const exactWords = (lines: Speech["lines"]): string => {
  const words = lines
    .map(({ text }) => text.trim())
    .join(" ")
    .trim();
  if (words === "") {
    throw new Error("A video of somebody speaking needs the exact words that are said");
  }
  // The words stand in double quotes themselves.
  return `"${words.replaceAll('"', "'")}"`;
};

const toneOf = (lines: Speech["lines"]): string => {
  const styles = [...new Set(lines.map(({ style }) => style.trim().toLowerCase()))];
  const words = styles.filter((style) => style !== "").join(", then ") || "calm";
  return `${/^[aeiou]/.test(words) ? "an" : "a"} ${words}`;
};

/** Everybody who does not speak listens, so that they do not stand as still as statues. */
const listeningLines = (shot: TakeWords["shot"], isAlone: boolean): string[] => {
  if (isAlone) {
    return [];
  }
  return isOverShoulder(shot)
    ? ["The listener stays turned away, still, with only a small nod, and does not speak."]
    : [
        "Nobody else speaks. The others listen, they blink, give small nods, and their lips stay closed.",
      ];
};

const speechLines = (
  shot: TakeWords["shot"],
  people: readonly PersonWords[],
  speech: Speech,
): string[] => {
  const speaker = people[speech.speaker];
  if (!speaker) {
    throw new Error("The one who is seen speaking is not in the picture");
  }
  const words = exactWords(speech.lines);
  const tone = toneOf(speech.lines);
  const language = languageName(speech.language);
  const isAlone = people.length === 1;
  const who = isAlone ? firstUpper(speaker.pronoun) : nameSpeaker(people, speaker);
  const { possessive, pronoun } = speaker;
  const isPlural = pronoun === "they" && isAlone;
  const [says, speaks] = isPlural ? ["say", "speak"] : ["says", "speaks"];
  const blinks = pronoun === "they" ? "they blink" : `${pronoun} blinks`;
  const lips = firstUpper(possessive);
  const spoken =
    speech.mode === "recording"
      ? [
          `${who} ${speaks} ${language}${isAlone ? " to someone off-camera" : ""} in ${tone} tone and ${says}: ${words}`,
          `${lips} lips articulate each word precisely in sync with the audio, ${blinks} and ${possessive} head moves slightly.`,
        ]
      : [
          `${who} ${says} in ${tone} voice, in ${language}: ${words}`,
          `${lips} lips move naturally in sync with ${possessive} words, ${blinks} once, and ${possessive} head moves slightly.`,
        ];
  return [
    ...spoken,
    ...(speech.hasOtherVoices ? [`${lips} lips stay closed while the audio is silent.`] : []),
    ...listeningLines(shot, isAlone),
  ];
};

/** What says when a scene happens, compared with another one. The light stays. */
const COMPARES_TIME =
  /\b(?:earlier|later|ago|same|next|previous|following|years?|months?|weeks?|days?|hours?|minutes?)\b/i;

const lightOf = (time: string): string =>
  time
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "" && !COMPARES_TIME.test(part))
    .join(", ") || "natural light";

const sameFaces = (shot: TakeWords["shot"], people: readonly PersonWords[]): string => {
  const [person, second] = people;
  if (!person) {
    return "everything stays exactly as it is";
  }
  if (second && isOverShoulder(shot)) {
    return "the face of the speaker stays exactly the same person";
  }
  const hasFaces = !isFromBehind(shot) && people.every(({ noun }) => noun !== "animal");
  if (!hasFaces) {
    return second ? "they all stay exactly the same" : `the ${person.noun} stays exactly the same`;
  }
  if (!second) {
    return "the face stays exactly the same person";
  }
  return people.length === 2
    ? "both faces stay exactly the same people"
    : "the people stay exactly the same";
};

/**
 * What the video model is told. It names people by how they look, asks for one small movement, and
 * holds the exact words of whoever is seen speaking.
 */
export const takePrompt = ({ people, shot, speech, time, world }: TakeWords): string => {
  const hasChild = people.some(({ subject }) => subject === "child");
  const seen = people.map((person) => describePerson(person, !hasChild));
  const movement = sentence(shot.movement);
  const acting = speech
    ? [movement, ...stayLines(shot, seen), ...speechLines(shot, seen, speech)]
    : [movement || quietMovement(seen), ...stayLines(shot, seen), ...stillLips(seen)];
  return oneLine(
    [
      speech && seen.length > 1 && isOverShoulder(shot)
        ? overShoulderOf(seen, speech.speaker)
        : sceneOf(shot, seen),
      cameraOf(shot),
      ...acting,
      sentence(`${lightOf(time)}, ${world.pictureWord}, ${sameFaces(shot, seen)}`),
    ].filter((line) => line !== ""),
  );
};
