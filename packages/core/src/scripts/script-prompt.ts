import { LANGUAGES, languageWriting, type Language } from "@packages/db/episodes/languages";
import type { Visuals } from "@packages/db/episodes/visuals";
import {
  EPISODE_ENDINGS,
  isQuestionEnding,
  type EpisodeEnding,
} from "@packages/db/scripts/endings";
import { MOTIONS } from "@packages/db/scripts/motions";
import type { ScriptContent, ShotContent } from "@packages/db/scripts/query";
import { FRAMINGS, SFX_KINDS, type StoryPace } from "@packages/db/scripts/style-enums";
import { DEFAULT_MAX_SECONDS, DEFAULT_MIN_SECONDS } from "@packages/db/stories/defaults";
import { dressOf } from "../characters/sheet-prompt";
import {
  cardReserveSeconds,
  pauseReserveSeconds,
  spokenMaxSeconds,
  VOTE_CARD_RESERVE_SECONDS,
  wantedShots,
} from "../stories/episode-length";
import { checkChildWords } from "../worlds/child-safety";
import { subjectOf } from "../worlds/subject-of";
import type { World } from "../worlds/world";
import { kindWords } from "../worlds/worlds";
import { keyOf, lookKey, NARRATOR, personKey, type Cast, type CastMember } from "./cast";
import { describeEnding, type Ending } from "./ending";
import { placeKeyOf, type KnownPlaces } from "./known-places";
import {
  KNOWN_OUTFIT_LENGTH,
  MAX_LINES,
  MAX_LOOKS,
  MAX_PEOPLE,
  MAX_PLACES,
  OPTION_COUNT,
  TEXT_LENGTHS,
  WANTED_PLACE_DESCRIPTION_LENGTH,
} from "./script-limits";

const EXAMPLE = {
  hook: "...",
  looks: [{ characterId: "c1", name: "burnt sleeve", outfit: "..." }],
  options: ["...", "..."],
  places: [
    { description: "...", name: "bakery" },
    { changedFrom: "bakery", description: "...", name: "bakery after the fire" },
  ],
  question: "...",
  scenes: [
    {
      place: "bakery",
      positions: [
        { characterId: "c1", side: "left", spot: "..." },
        { characterId: "c2", side: "right", spot: "..." },
      ],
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
          characters: ["burnt sleeve"],
          lines: [{ speaker: "narrator", style: "low", text: "..." }],
          motion: "static",
          picture: "...",
        },
      ],
      time: "the same morning, smoke in the light",
    },
  ],
};

const spokenFields = (ending: EpisodeEnding): string => {
  if (isQuestionEnding(ending)) {
    return "hook, text, question and options";
  }
  if (ending === "to_be_continued") {
    return "hook, text and teaser";
  }
  return "hook and text";
};

const closeRules = (ending: EpisodeEnding): string => {
  if (ending === "to_be_continued") {
    return `- The last line ends on a hook. It never asks the viewers to choose, vote, comment or follow.
- teaser is one short question about this episode's cliffhanger and its main character, in the language of the story, ending with a question mark.
- Do not write a follow invite. The app adds the fixed follow text after the teaser.
- Do not include question or options.`;
  }
  if (ending === "end_of_story") {
    return `- The last line resolves the story. It is not a cliffhanger, and it never asks the viewers to vote or comment.
- Do not include question or options.`;
  }
  return `- The last line ends on the cliffhanger. It never names the options and never asks the viewers to vote or comment.
- question is only the short question for the vote. options are ${OPTION_COUNT.min} or ${OPTION_COUNT.max} different ways the story can go on. Keep the question and each option short, so the vote card stays near ${String(VOTE_CARD_RESERVE_SECONDS)} seconds.`;
};

/** Length the writer, the changer and the director check are told. */
export const lengthRules = ({
  ending,
  maxSeconds,
  minSeconds,
  pace = "fast",
}: Pick<StoryBrief, "ending" | "maxSeconds" | "minSeconds"> & {
  pace?: StoryPace;
}): string => {
  const spokenMax = spokenMaxSeconds(maxSeconds, ending);
  const shots = wantedShots(minSeconds, spokenMax, pace);
  const card = isQuestionEnding(ending) ? "vote card" : "end card";
  return `- ${String(minSeconds)} to ${String(spokenMax)} seconds when spoken, in ${String(shots.min)} to ${String(shots.max)} shots. A shot is one still picture and has 1 to 3 short lines, never none.
- The video adds a short pause before and after every shot, and between lines of the same shot, about ${String(pauseReserveSeconds(maxSeconds, ending))} seconds together for this length. After the last line comes the ${card}, which takes about ${String(cardReserveSeconds(ending))} seconds. Keep the whole finished video, including those pauses and the ${card}, at ${String(maxSeconds)} seconds or less.`;
};

interface RuleWords {
  close: string;
  ending: EpisodeEnding;
  length: string;
  language: string;
  pace: StoryPace;
  pictureWord: string;
  spoken: string;
  visuals: Visuals;
}

const fastPaceRules = (): string => `Rules for fast-paced dramatic episodes (golden structure):
- Cold open at the hottest moment of conflict — zero slow setup or exposition.
- Run 2 to 3 parallel storylines and cross-cut briskly between them so tension builds across scenes.
- Deliver a fresh turn, secret, threat, or reveal every 15 to 20 seconds, and cut hard on a cliffhanger.
- Dialogue-driven: advance the plot through sharp, short character lines. Keep the narrator to at most 1 or 2 very short lines in the entire episode, and only if the plot would otherwise be unclear.
- Write short, punchy sentences and give each line an energetic, tense, emotional TTS style (for example: "urgent, breathless", "sharp, defensive", "cold, menacing") — never slow or flat.
- Reveal backstory through dialogue plus brief 2 to 4 second flashback cut-ins. Mark a flashback scene or shot with isFlashback: true and flashbackCaption (a short time label in the story language), using the characters' looks from that earlier time.
- Cut fast: 2.5 to 4 seconds per shot, using shot/reverse-shot close-ups during dialogue (speaker, then reaction).
- Reuse a single 9:16 picture across multiple shots with reusePictureOf (zero-based index of an earlier shot) and framing (${FRAMINGS.join(", ")}) plus optional cropX, cropY (0 to 1) and cropZoom (1 to 3). Compose base pictures cleanly with clear subjects so tight crops stay sharp.
- Reserve motion "punch_in" for sharp shock or reveal beats, and optionally set sfx (${SFX_KINDS.join(", ")}) on key beats.`;

const videoShotRules = (): string => `Rules for video episodes:
- Dialogue coverage means a cut on every speaker change: one shot for each speaker turn. Consecutive lines of the same speaker may share a shot. Each clip made from its approved picture is at most 10 seconds long.
- At most one visible speaker per talking shot: a talking shot holds only that speaker's lines, never two characters speaking on camera in the same shot. Frame the speaker as a close-up or medium close-up of the face, or over the shoulder of the listener: the listener is seen from behind with no face, and only the speaker's face is seen talking.
- Add a short reaction shot of the listener (1 to 2 seconds, lips closed) where a line lands, such as a look, a blink or a small nod. A reaction shot and a wide establishing shot have an empty lines list: this is the one case where a shot has no line.
- Open each new place or new time with a wide establishing shot that shows where everybody stands. The finished video dips to black there.
- Every entrance, exit, sitting down and standing up happens on screen, in a shot of its own. Nobody appears or leaves between two shots.
- Each shot continues the state that the shot before left: positions, clothes, things in hands, doors, damage and light. Nothing pops in or out between shots.
- Keep each character's left, center, or right screen position fixed within a place and a story day (the 180-degree rule). In an over-the-shoulder shot the speaker keeps their side.
- Keep every shot short (about 2 to 6 seconds) with 1 or 2 short lines, never long speeches. When a shot exceeds 10 seconds, split it into chained clips that share the same picture and chain each next clip from the previous clip's exact last frame.
- Never start or end a talking shot on a kissing or closed-mouth picture; use a separated, speaking-ready picture or make it a silent shot.
- Give the narrator separate shots, or play narration over silent place or reaction shots where nobody speaks on camera.
- Describe one simple, still moment that works with a tiny movement. Walking across the room, turning around, entering or leaving is a shot of its own.
- One continuous shot for a whole scene with several speakers is an explicit option of the user (the helper skill Continuous sequence), never the default.`;

const ruleText = ({
  close,
  ending,
  language,
  length,
  pace,
  pictureWord,
  spoken,
  visuals,
}: RuleWords): string => `Rules for the story:
- ${spoken} are in ${language}. Everything else is in English.
- ${pace === "fast" ? "2 to 3 parallel threads that cross-cut tightly, every beat escalating the conflict." : "One thread that holds together: one situation, one or two places if possible (a changed place does not count), every line following the one before."}
${length}
- A scene is one place at one time. Keep scenes short, with at most two different speakers in each, and count the narrator as one.
- speaker is the key of a character, or "${NARRATOR}". Use only the characters listed above.
- hook is a few strong words shown over the first picture.
${close}

Rules for the pictures:
- Every picture is drawn alone, by an image model that remembers nothing. It gets only the text of that picture, the reference pictures of its people and a picture of its place. In a scene with positions that picture shows everybody in place, and the positions are added to the text.
- Places that are listed above exist already and have pictures. One that is "after a change" shows a place from that moment on: once it was seen, never go back to the place before it. When a scene fits one, use its key, such as "p1", as the place of the scene or in changedFrom. Leave it out of places, and do not add a similar place. What stands there stays as described.
- places lists each new place once, and a changed place as a place of its own, at most ${MAX_PLACES} together. description shows it without people, and names its fixed landmarks and where they are. Vehicles and other important things that stand there from the start belong in it, each with its colour and kind, where it stands and which way it faces. Each scene uses the exact name of a new place or the key of an existing one.
- When something happens that changes a place for good, such as a crash, a broken window or a mess, add a new place after it in the list, with "changedFrom": the exact name or key of the place it changed. Its description says what is there now: every vehicle or important thing with its colour and kind, where it stands, which way it faces, and the damage. Start a new scene where the change happens, and use the newest place from then on. Leave changedFrom out for every other place. An example may show a changed place, but add one only when something really changes.
- When the clothes or the condition of a person change for good, such as other clothes, a torn or wet coat, a bandage or a cast, add a new look to looks, at most ${MAX_LOOKS}. characterId is the key of the person, name is short and used once, and outfit says everything they wear from head to toe and their condition, because it is drawn from these words alone. Use the new look in every picture from then on. Face, hair and body never change. Leave looks empty when nobody changes, and never add one that is like a look above.
- Name each vehicle or important thing with the same colour and words in every description and picture.
- time locks the time of day, the light and the weather of the scene.
- picture describes one ${pictureWord} vertical 9:16 still: first the framing and where the camera stands, then who is where, seated or standing, facing which way, what they do and feel, and which landmark is behind them.
- In picture, call the characters by their names. Do not describe their face or clothes, because reference pictures show them.
- characters lists everyone in the picture once, at most ${MAX_PEOPLE}: the key of a person, such as "c1", when they wear what stands under Wears, the key of another look, such as "c1.2", or the exact name of a new look. A speaker can also be heard without being seen. When the frame of a scene with positions is wide enough to show the seat of somebody, list them too and say what they do: nobody disappears from their seat between two pictures.
- Keep each person on the same side of the frame during a scene, and say whether they are inside or outside a car or a room.
- Give every scene with two or more people positions: everybody who is there in the scene, also those out of frame in a shot or only sitting in the background, listed from the viewer's left to right, at most ${MAX_PEOPLE}. characterId is the key of the person, side is left, center or right, and spot says seated or standing, on what, where and facing which way. Consecutive scenes at the same place keep the same side and spot words unless the person moved. A person who moves, arrives or leaves for good starts a new scene with new positions.
- The camera always looks at a place from the same side, never back from the far end. Things stay where the description of the place puts them.
- No text, captions or watermarks in a picture.
- motion is how the video moves over the still: ${MOTIONS.join(", ")}.
- Optional shot fields: framing (${FRAMINGS.join(", ")}), cropX/cropY (0 to 1), cropZoom (1 to 3), reusePictureOf (0-based index of an earlier shot), isFlashback, flashbackCaption (in the story language), and sfx (${SFX_KINDS.join(", ")}). Scenes may also set isFlashback and flashbackCaption.${
  pace === "fast"
    ? `

${fastPaceRules()}`
    : ""
}${
  visuals === "video"
    ? `

${videoShotRules()}`
    : ""
}

Longest allowed texts, in characters: hook ${TEXT_LENGTHS.hook}, text ${TEXT_LENGTHS.lineText}, style ${TEXT_LENGTHS.style}, picture ${TEXT_LENGTHS.picture}, description ${WANTED_PLACE_DESCRIPTION_LENGTH}, name ${TEXT_LENGTHS.placeName}, time ${TEXT_LENGTHS.time}, spot ${TEXT_LENGTHS.spot}, question ${TEXT_LENGTHS.question}, option ${TEXT_LENGTHS.option}${ending === "to_be_continued" ? `, teaser ${TEXT_LENGTHS.teaser}` : ""}. A shot has at most ${MAX_LINES} lines.`;

const rules = (brief: StoryBrief): string =>
  ruleText({
    close: closeRules(brief.ending),
    ending: brief.ending,
    length: lengthRules(brief),
    language: languageWriting(brief.language),
    pace: brief.pace ?? "fast",
    pictureWord: brief.world.pictureWord,
    spoken: spokenFields(brief.ending),
    visuals: brief.visuals ?? "pictures",
  });

const checks = (
  ending: EpisodeEnding,
): string => `Before you answer, read the whole script three times and fix every problem you find.

As the writer:
- Each shot follows from the one before. Nothing happens without a cause, and nobody knows or holds something that no earlier shot explains.
- Each spoken line fits what its picture shows.${
  isQuestionEnding(ending) ? "\n- Each option leads the story a different way." : ""
}${
  ending === "to_be_continued"
    ? "\n- The teaser is one short question about this cliffhanger and the main character, and it ends with a question mark."
    : ""
}

As the director:
- The spoken length and the whole finished video stay within the limits above.
- Every event that the story depends on is visible in a picture, not only told in a line.
- Whatever stands in a place from the start is in the description of that place. Every lasting change has its own changed place, and every lasting change of a person its own look, used from then on.
- Read the pictures of each scene in order: people, doors, things in hands and damage stay as the shot before left them, unless something visibly changes them.
- Every picture says where each important thing that it shows is, which way it faces and its damage, in the same words as the place. This also counts for what is seen through a window.

As the camera operator:
- Each picture can be understood without the others: the framing, where the camera stands, and what is on the left and right of the frame. Left and right are always those of the viewer.
- The camera stays on the same side of the place as in its description, and shows only what can be seen from there.
- Each picture is one frozen moment that fits a tall 9:16 frame, with no movement from one state to another.`;

const ANSWER_START =
  "Answer with the complete script as one JSON object in one code block, and nothing else. Mark the code block as text (```text), not as json.";

const exampleOf = (ending: EpisodeEnding): unknown => {
  if (isQuestionEnding(ending)) {
    return EXAMPLE;
  }
  const closed = {
    hook: EXAMPLE.hook,
    looks: EXAMPLE.looks,
    places: EXAMPLE.places,
    scenes: EXAMPLE.scenes,
  };
  return ending === "to_be_continued" ? { ...closed, teaser: "..." } : closed;
};

const answerForm = (ending: EpisodeEnding): string => `${ANSWER_START} The form is:

${JSON.stringify(exampleOf(ending), undefined, 2)}`;

const writeIntro = (ending: EpisodeEnding): string => {
  if (ending === "to_be_continued") {
    return "Write the script of a short vertical video. It is made of still pictures with spoken lines, and it stops on a hook so the story can go on later.";
  }
  if (ending === "end_of_story") {
    return "Write the script of a short vertical video. It is made of still pictures with spoken lines, and it brings the story to its end.";
  }
  return "Write the script of a short vertical video. It is made of still pictures with spoken lines, and the viewers vote on how it goes on.";
};

const changeIntro = (ending: EpisodeEnding): string => {
  if (ending === "to_be_continued") {
    return "Change the script of a short vertical video. It is made of still pictures with spoken lines, and it stops on a hook so the story can go on later.";
  }
  if (ending === "end_of_story") {
    return "Change the script of a short vertical video. It is made of still pictures with spoken lines, and it brings the story to its end.";
  }
  return "Change the script of a short vertical video. It is made of still pictures with spoken lines, and the viewers vote on how it goes on.";
};

const childrenOf = ({ cast, world }: StoryBrief): CastMember[] =>
  [...cast.values()].filter(({ kind }) => subjectOf(world, kind) === "child");

const fitsChild = (text: string): boolean => {
  try {
    checkChildWords(text);
    return true;
  } catch {
    return false;
  }
};

/** Beside a child, the small outfit of an adult's own sheet is not named. */
const wornBy = (clothes: string, hasChild: boolean): string =>
  !hasChild || fitsChild(clothes)
    ? clothes
    : "a reference outfit that is not for this story, so give them a new look with everyday clothes";

const briefly = (outfit: string): string =>
  outfit.length > KNOWN_OUTFIT_LENGTH ? `${outfit.slice(0, KNOWN_OUTFIT_LENGTH)}…` : outfit;

const describeCast = (world: World, cast: Cast, hasChild: boolean): string =>
  cast.size === 0
    ? `There are no characters. Tell the story with the narrator only.`
    : `Characters:\n${[...cast]
        .map(([key, character]) => {
          const { appearance, clothes } = dressOf(world, character);
          const { kind } = character;
          const what = kind && kindWords(world, kind).inScript;
          return [
            `${key}: ${character.name}`,
            ...(what ? [`Kind: ${what}`] : []),
            `Appearance: ${appearance}`,
            `Wears: ${wornBy(clothes, hasChild)}`,
            ...character.looks.map(
              (look, index) => `${lookKey(key, index)}, ${look.name}: ${briefly(look.outfit)}`,
            ),
          ].join("\n  ");
        })
        .join("\n")}`;

const childRuleText = (
  children: string,
): string => `Rules for children, which come before all others:
- Each of these is a child: ${children}.
- In every line and picture a child is fully dressed in everyday children's clothes, does ordinary things that children do, and is calm and natural in how they sit and stand.
- In a picture with a child, every person is fully dressed. When what a person wears shows less, give them a new look with ordinary everyday clothes and use it there.`;

/** What the writer is told about the children of the cast. Also refuses words that do not fit them. */
const childRules = (brief: StoryBrief, ...notes: readonly string[]): string[] => {
  const children = childrenOf(brief);
  if (children.length === 0) {
    return [];
  }
  const texts = children.flatMap(({ description, looks, name }) => [
    name,
    description,
    ...looks.flatMap((look) => [look.name, look.outfit]),
  ]);
  checkChildWords(brief.title, brief.idea, ...texts, ...notes);
  const names = children.map(({ name }) => name).join(", ");
  return [childRuleText(names)];
};

const describePlaces = (places: KnownPlaces): string[] => {
  const lines = [...places].map(([key, { changedFromId, description, name }]) => {
    const before = [...places].find(([, { id }]) => id === changedFromId)?.[0];
    return `${key}: ${name}${before ? ` (${before} after a change)` : ""}\n  ${description}`;
  });
  return lines.length === 0 ? [] : [`Places that exist already:\n${lines.join("\n")}`];
};

export interface StoryBrief {
  cast: Cast;
  ending: EpisodeEnding;
  episodeNumber: number;
  idea: string;
  language: Language;
  maxSeconds: number;
  minSeconds: number;
  pace?: StoryPace | undefined;
  places: KnownPlaces;
  /** The enabled helper skills of the story, made by skillsPrompt. Empty or left out for none. */
  skills?: string | undefined;
  title: string;
  visuals?: Visuals | undefined;
  world: World;
}

const describeStory = (brief: StoryBrief): string => {
  const { cast, episodeNumber, idea, places, title, world } = brief;
  return [
    `Title: ${title}\nEpisode: ${episodeNumber}`,
    `What happens:\n${idea}`,
    describeCast(world, cast, childrenOf(brief).length > 0),
    ...describePlaces(places),
  ].join("\n\n");
};

const skillsOf = ({ skills }: StoryBrief): string[] => (skills ? [skills] : []);

/** Asks for a new script. */
export const writePrompt = (brief: StoryBrief, before: Ending | null): string =>
  [
    writeIntro(brief.ending),
    describeStory(brief),
    ...(before ? [describeEnding(brief.cast, brief.places, before)] : []),
    ...skillsOf(brief),
    rules(brief),
    ...childRules(brief),
    checks(brief.ending),
    answerForm(brief.ending),
  ].join("\n\n");

/** Most shots need none of these. JSON leaves out what is undefined, which keeps the message short. */
const styleOf = (shot: ShotContent) => ({
  cropX: shot.cropX ?? undefined,
  cropY: shot.cropY ?? undefined,
  cropZoom: shot.cropZoom ?? undefined,
  framing: shot.framing === "wide" ? undefined : shot.framing,
  reusePictureOf: shot.reusePictureOf ?? undefined,
  sfx: shot.sfx === "none" ? undefined : shot.sfx,
});

const flashbackOf = ({
  flashbackCaption,
  isFlashback,
}: Pick<ShotContent, "flashbackCaption" | "isFlashback">) =>
  isFlashback ? { flashbackCaption, isFlashback } : {};

const positionsOf = (cast: Cast, { positions = [] }: ScriptContent["scenes"][number]) =>
  positions.length === 0
    ? {}
    : {
        positions: positions.map(({ characterId, side, spot }) => ({
          characterId: keyOf(cast, characterId),
          side,
          spot,
        })),
      };

const toAnswer = (
  { cast, ending, places: known }: StoryBrief,
  { hook, looks, options, places, question, scenes, teaser }: ScriptContent,
): string =>
  JSON.stringify({
    hook,
    looks: looks
      .filter(({ lookId }) => !lookId)
      .map(({ characterId, name, outfit }) => ({
        characterId: keyOf(cast, characterId),
        name,
        outfit,
      })),
    ...(isQuestionEnding(ending) ? { options } : {}),
    places: places
      .filter(({ placeId }) => !placeId)
      .map(({ changedFrom, description, name }) => ({
        ...(changedFrom ? { changedFrom: placeKeyOf(known, changedFrom) } : {}),
        description,
        name,
      })),
    ...(isQuestionEnding(ending) ? { question } : {}),
    scenes: scenes.map((scene) => ({
      ...flashbackOf(scene),
      place: placeKeyOf(known, scene.place),
      ...positionsOf(cast, scene),
      shots: scene.shots.map((shot) => ({
        ...flashbackOf(shot),
        ...styleOf(shot),
        characters: shot.characters.map((person) => personKey(cast, person)),
        lines: shot.lines.map(({ speaker, style, text }) => ({
          speaker: keyOf(cast, speaker),
          style,
          text,
        })),
        motion: shot.motion,
        picture: shot.picture,
      })),
      time: scene.time,
    })),
    ...(ending === "to_be_continued" ? { teaser: teaser ?? "" } : {}),
  });

const NEW_PARTS =
  'A new place is written as {"changedFrom":"...","description":"...","name":"..."}, and a new look as {"characterId":"c1","name":"...","outfit":"..."}. The positions of a scene are written as "positions":[{"characterId":"c1","side":"left","spot":"..."}].';

/**
 * Asks for changes. It repeats the story and the rules, because the old chat can be gone. The episode
 * before is left out, because the script already goes on from there and a long one fills the message.
 */
export const changePrompt = (brief: StoryBrief, script: ScriptContent, notes: string): string =>
  [
    changeIntro(brief.ending),
    describeStory(brief),
    ...skillsOf(brief),
    rules(brief),
    ...childRules(brief, notes),
    `The script now:\n${toAnswer(brief, script)}`,
    `Change this, and keep everything else as it is:\n${notes}`,
    `${ANSWER_START} Use the same form as the script now. ${NEW_PARTS}`,
  ].join("\n\n");

/**
 * Asks Gemini to check what it just wrote in this chat, before pictures are made from it. `notes`
 * are the changes that the user asked for. The script is not repeated, because a long one would not
 * fit in one message.
 */
export const reviewPrompt = (brief: StoryBrief, notes?: string): string =>
  [
    "Check the script that you just wrote, before its pictures are made. The story and the rules are the ones in my message before.",
    `Keep these length rules:\n${lengthRules(brief)}`,
    ...(notes ? [`I asked for these changes, and they win over the checks:\n${notes}`] : []),
    checks(brief.ending),
    "Copy every text that has no problem word for word, because its picture may exist already. Change only what breaks a rule or a check. When nothing does, answer with the script as it is.",
    `${ANSWER_START} Use the same form as before.`,
  ].join("\n\n");

const GUIDE_INTRO = `These are the director rules and the self-check that the app's own writer gets. Follow them when you write or change a script yourself, and check the script before you save it.

Where they speak of keys and lists, this is what you give to scripts_save and scripts_saveShot:
- The characters "listed above" are those of the episode (characters_list with episodeId). A key such as "c1" is the id of the character. The speaker "narrator" is null.
- A look, such as "c1.2" or the name of a new one, is the id of the character with the name of the look. What stands under Wears is look null.
- The places "listed above" are those of the episode (places_list with episodeId). A key such as "p1" is the name of the place.`;

/** The rules and checks of the writer, for an agent that writes a script itself. */
export const scriptGuide = (): string =>
  [
    GUIDE_INTRO,
    ruleText({
      close: EPISODE_ENDINGS.map(
        (ending) => `When script.ending is ${ending}:\n${closeRules(ending)}`,
      ).join("\n"),
      language: `the original language of the story (${LANGUAGES.map(
        (language) => `${language}: ${languageWriting(language)}`,
      ).join(", ")})`,
      ending: "to_be_continued",
      pace: "fast",
      length: EPISODE_ENDINGS.map((ending) =>
        lengthRules({
          ending,
          maxSeconds: DEFAULT_MAX_SECONDS,
          minSeconds: DEFAULT_MIN_SECONDS,
          pace: "fast",
        }),
      ).join("\n"),
      pictureWord: "(photorealistic, or the other style of the story's world)",
      spoken: "The spoken fields (hook, text, and with a question ending question and options)",
      visuals: "pictures",
    }),
    `When the episode is made of video (episodes_setVisuals with video), also follow these rules:\n${videoShotRules()}`,
    childRuleText("every character of a kind that is a child (worlds_list shows the kinds)"),
    "The check about options is only for a question ending. The check about the teaser is only for a to_be_continued ending.",
    checks("question"),
    checks("to_be_continued"),
    `Longest allowed texts, in characters: hook ${TEXT_LENGTHS.hook}, text ${TEXT_LENGTHS.lineText}, style ${TEXT_LENGTHS.style}, picture ${TEXT_LENGTHS.picture}, description ${WANTED_PLACE_DESCRIPTION_LENGTH}, name ${TEXT_LENGTHS.placeName}, time ${TEXT_LENGTHS.time}, spot ${TEXT_LENGTHS.spot}, question ${TEXT_LENGTHS.question}, option ${TEXT_LENGTHS.option}. A shot has at most ${MAX_LINES} lines.`,
  ].join("\n\n");
