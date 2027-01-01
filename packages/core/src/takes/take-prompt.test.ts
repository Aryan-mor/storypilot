import { describe, expect, it } from "vitest";
import { WORLDS } from "../worlds/worlds";
import type { SeenPerson } from "./person-words";
import { takePrompt, type Speech, type TakeWords } from "./take-prompt";

const IDA: SeenPerson = {
  description: "A woman; long dark hair",
  kind: "woman",
  outfit: "A green wool coat",
  subject: "adult",
};
const TOM: SeenPerson = {
  description: "A man; short grey hair",
  kind: "man",
  outfit: "A white shirt",
  subject: "adult",
};

const shot = (rest: Partial<TakeWords["shot"]> = {}): TakeWords["shot"] => ({
  framing: "wide",
  motion: "static",
  movement: "",
  picture: "Photorealistic vertical 9:16 medium close-up of Ida, who walks to the window",
  ...rest,
});

const speech = (rest: Partial<Speech> = {}): Speech => ({
  hasOtherVoices: false,
  language: "en",
  lines: [{ style: "Quiet, tense", text: "Is anybody there?" }],
  mode: "model",
  speaker: 0,
  ...rest,
});

const prompt = (rest: Partial<TakeWords> = {}): string =>
  takePrompt({
    people: [IDA],
    shot: shot(),
    time: "four years earlier, night, cool blue moonlight",
    world: WORLDS.real,
    ...rest,
  });

describe("takePrompt", () => {
  it("keeps a shot without a speaker almost still, with closed lips", () => {
    expect(prompt()).toBe(
      "Medium close-up of a woman with long dark hair, in a green wool coat. Locked-off camera. She blinks slowly and takes one quiet breath. Nobody speaks, her lips stay still. Night, cool blue moonlight, photorealistic, the face stays exactly the same person.",
    );
  });

  it("lets the model speak the exact words", () => {
    expect(prompt({ speech: speech() })).toBe(
      'Medium close-up of a woman with long dark hair, in a green wool coat. Locked-off camera. She says in a quiet, tense voice, in English: "Is anybody there?" Her lips move naturally in sync with her words, she blinks once, and her head moves slightly. Night, cool blue moonlight, photorealistic, the face stays exactly the same person.',
    );
  });

  it("holds the exact words in the language of the recording that drives the lips", () => {
    const lines = [
      { style: "low, uneasy", text: "کسی اونجاست؟" },
      { style: "low, uneasy", text: "جواب بده." },
    ];
    expect(prompt({ speech: speech({ language: "fa", lines, mode: "recording" }) })).toBe(
      'Medium close-up of a woman with long dark hair, in a green wool coat. Locked-off camera. She speaks Persian to someone off-camera in a low, uneasy tone and says: "کسی اونجاست؟ جواب بده." Her lips articulate each word precisely in sync with the audio, she blinks and her head moves slightly. Night, cool blue moonlight, photorealistic, the face stays exactly the same person.',
    );
  });

  it("refuses somebody who speaks without words", () => {
    expect(() => prompt({ speech: speech({ lines: [] }) })).toThrow("needs the exact words");
    expect(() => prompt({ speech: speech({ lines: [{ style: "low", text: " " }] }) })).toThrow(
      "needs the exact words",
    );
    expect(() => prompt({ speech: speech({ speaker: 1 }) })).toThrow("not in the picture");
  });

  it("names the speaker by look, and keeps everybody else quiet", () => {
    const two = prompt({ people: [IDA, TOM], speech: speech({ speaker: 1 }) });
    expect(two).toContain("of a woman with long dark hair, in a green wool coat, and a man with");
    expect(two).toContain("The man says in a quiet, tense voice");
    expect(two).toContain(
      "The others listen, they blink, give small nods, and their lips stay closed.",
    );
    expect(two).toContain("both faces stay exactly the same people");
    const alike = { ...TOM, description: "A man; red hair with grey" };
    expect(prompt({ people: [TOM, alike], speech: speech({ speaker: 1 }) })).toContain(
      "The man with red hair says",
    );
  });

  it("shows only the face of the speaker over the shoulder of the listener", () => {
    const over = shot({ picture: "Over-the-shoulder shot of Tom, with Ida in the foreground" });
    const words = prompt({ people: [IDA, TOM], shot: over, speech: speech({ speaker: 1 }) });
    expect(words).toContain(
      "Over-the-shoulder shot of a man with short grey hair, in a white shirt who faces the camera, with the back of a woman with long dark hair, in a green wool coat in the foreground, seen from behind with no face visible.",
    );
    expect(words).toContain("Nobody turns around.");
    expect(words).toContain("The listener stays turned away");
    expect(words).toContain("the face of the speaker stays exactly the same person");
    expect(words).not.toContain("both faces");
  });

  it("lets two people who do not speak listen instead of freezing", () => {
    expect(prompt({ people: [IDA, TOM] })).toContain(
      "They blink slowly, breathe quietly and nod very slightly. Nobody speaks, all lips stay closed.",
    );
  });

  it("closes the lips while somebody else is heard", () => {
    expect(prompt({ speech: speech({ hasOtherVoices: true, mode: "recording" }) })).toContain(
      "Her lips stay closed while the audio is silent.",
    );
  });

  it("takes the movement, the camera and the crop of the shot", () => {
    const words = prompt({
      shot: shot({
        framing: "closeup",
        motion: "push_in",
        movement: "her fingers press the glass",
      }),
    });
    expect(words).toMatch(
      /^Close-up of .*\. One very slow push-in\. Her fingers press the glass\. /,
    );
    expect(words).not.toContain("blinks");
  });

  it("does not let anybody turn around or walk away", () => {
    const behind = prompt({ shot: shot({ picture: "Full shot of Ida from behind, at the door" }) });
    expect(behind).toContain(
      "Full shot of a woman with long dark hair, in a green wool coat, seen from behind.",
    );
    expect(behind).toContain("Nobody turns around. Everybody stays where they are.");
    expect(behind).toContain("the woman stays exactly the same");
  });

  it("shows a picture without people as it is", () => {
    expect(prompt({ people: [], shot: shot({ picture: "Wide shot of a letter" }), time: "" })).toBe(
      "Wide shot without people. Locked-off camera. Only light and air move a little. Natural light, photorealistic, everything stays exactly as it is.",
    );
  });

  it("leaves the clothes out beside a child", () => {
    const child: SeenPerson = { description: "", kind: "girl", outfit: null, subject: "child" };
    const words = prompt({ people: [IDA, child] });
    expect(words).toContain("a woman with long dark hair, and a girl.");
    expect(words).not.toContain("coat");
  });
});
