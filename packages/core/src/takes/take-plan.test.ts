import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase } from "@packages/db/database";
import type { Language } from "@packages/db/episodes/languages";
import { approveEpisodeRecording, saveEpisodeRecording } from "@packages/db/recordings/query";
import { recordingIdSchema, recordingNameSchema } from "@packages/db/recordings/recording-file";
import { saveScriptVersion } from "@packages/db/scripts/version-query";
import { saveSpeech } from "@packages/db/stories/speech-query";
import { chooseCharacterVoice, chooseNarratorVoice } from "@packages/db/voices/query";
import { runCommand } from "../commands";
import { approveEpisodeVersion } from "../scripts/write-script";
import { listVoiceParts } from "../voice/voice-parts";
import { planTakes } from "./take-plan";
import { createTestEpisode, testShot, type TestEpisode } from "./test-episode";

let env: TestEpisode;

const recordAll = (language: Language): void => {
  chooseNarratorVoice(env.db, language, "voice-narrator");
  chooseCharacterVoice(env.db, env.ida.id, language, "voice-ida");
  chooseCharacterVoice(env.db, env.tom.id, language, "voice-tom");
  for (const part of listVoiceParts(env.db, env.episode.id, language)) {
    const id = recordingIdSchema.parse(randomUUID());
    const name = recordingNameSchema.parse(`${randomUUID()}-0.wav`);
    saveEpisodeRecording(env.db, {
      episodeId: env.episode.id,
      files: [{ isUnclear: false, lineCount: part.lines.length, mediaType: "audio/wav", name }],
      id,
      key: part.key,
    });
    approveEpisodeRecording(env.db, env.episode.id, id);
  }
};

const addPersian = (idaText = "سلام تام", tomText = "سلام آیدا"): void => {
  const [shot] = env.shots();
  if (!shot) {
    throw new Error("No shot");
  }
  const lines = shot.lines.map((line, index) => ({
    position: index,
    shotId: shot.id,
    style: "low",
    text: index === 0 ? idaText : tomText,
  }));
  saveScriptVersion(env.db, env.episode.id, "fa", {
    hook: "حالا",
    lines,
    options: [],
    question: "",
    teaser: "",
  });
  approveEpisodeVersion(env.db, env.episode.id, "fa");
};

beforeEach(() => {
  env = createTestEpisode();
});

afterEach(() => {
  closeDatabase(env.db);
});

describe("planTakes", () => {
  it("plans shared shots once across languages and keeps lips still", () => {
    env.save(testShot("Wide shot of bakery", [env.ida], null));
    env.approveScript();
    env.draw();
    recordAll("en");

    const [shotPlan] = planTakes(env.db, env.episode.id);
    expect(shotPlan?.kind).toBe("shared");
    expect(shotPlan?.versions).toHaveLength(1);
    expect(shotPlan?.versions[0]?.language).toBeNull();
    expect(shotPlan?.versions[0]?.waitingFor).toBeNull();
    expect(shotPlan?.versions[0]?.plan?.guide).toBeNull();
    expect(shotPlan?.versions[0]?.plan?.prompt).toContain("Nobody speaks");
  });

  it("plans one take per spoken language for on-camera speech and includes exact words", () => {
    env.save(testShot("Close-up of Ida", [env.ida], env.ida));
    env.approveScript();
    env.draw();
    addPersian("سلام");
    saveSpeech(env.db, env.story.id, { language: "en", mode: "model", spokenIn: "en" });
    saveSpeech(env.db, env.story.id, { language: "fa", mode: "recording", spokenIn: "fa" });
    saveSpeech(env.db, env.story.id, { language: "de", mode: "recording", spokenIn: "en" });
    recordAll("en");
    recordAll("fa");

    const [shotPlan] = planTakes(env.db, env.episode.id);
    expect(shotPlan?.kind).toBe("onCamera");
    expect(shotPlan?.speaker).toBe(env.ida.id);
    // German is spoken in English, so it shares English's video.
    expect(shotPlan?.versions.map(({ language }) => language)).toEqual(["en", "fa"]);

    const [english, persian] = shotPlan?.versions ?? [];
    expect(english?.waitingFor).toBeNull();
    expect(english?.plan?.guide).toBeNull();
    expect(english?.plan?.spokenByModel).toBe("Line 1 of Ida.");
    expect(english?.plan?.prompt).toContain('"Line 1 of Ida."');

    expect(persian?.waitingFor).toBeNull();
    expect(persian?.plan?.guide).toMatchObject({ ownLines: [0] });
    expect(persian?.plan?.spokenByModel).toBeNull();
    expect(persian?.plan?.prompt).toContain('"سلام"');
  });

  it("changes the take key when switching speech mode", () => {
    env.save(testShot("Close-up of Ida", [env.ida], env.ida));
    env.approveScript();
    env.draw();
    recordAll("en");

    saveSpeech(env.db, env.story.id, { language: "en", mode: "model", spokenIn: "en" });
    const modelKey = planTakes(env.db, env.episode.id)[0]?.versions[0]?.plan?.key;

    saveSpeech(env.db, env.story.id, { language: "en", mode: "recording", spokenIn: "en" });
    const recordingKey = planTakes(env.db, env.episode.id)[0]?.versions[0]?.plan?.key;

    expect(modelKey).toBeDefined();
    expect(recordingKey).toBeDefined();
    expect(recordingKey).not.toBe(modelKey);
  });

  it("uses recording mode when another speaker is heard in the same shot", () => {
    env.save(testShot("Close-up of Ida", [env.ida], env.ida, null));
    env.approveScript();
    env.draw();
    recordAll("en");
    saveSpeech(env.db, env.story.id, { language: "en", mode: "model", spokenIn: "en" });

    const [shotPlan] = planTakes(env.db, env.episode.id);
    const english = shotPlan?.versions[0];
    expect(english?.plan?.guide).toMatchObject({ ownLines: [0] });
    expect(english?.plan?.spokenByModel).toBeNull();
    expect(english?.plan?.prompt).toContain('"Line 1 of Ida."');
    expect(english?.plan?.prompt).toContain("lips stay closed while the audio is silent");
  });

  it("makes two-speaker shots on camera for the main speaker, and picture shots have no versions", () => {
    env.save(
      testShot("Medium shot of Ida and Tom", [env.ida, env.tom], env.ida, env.tom),
      testShot("Wide shot of bakery", [env.ida], env.ida),
    );
    env.approveScript();
    env.draw();
    const [, second] = env.shots();
    expect(
      runCommand({ db: env.db }, "scripts.setShotVisual", {
        shotId: second?.id,
        visual: "picture",
      }),
    ).toMatchObject({ ok: true });

    const [two, picture] = planTakes(env.db, env.episode.id);
    expect(two?.kind).toBe("onCamera");
    expect(two?.speaker).toBe(env.ida.id);
    expect(two?.versions.length).toBeGreaterThan(0);
    expect(two?.speakers).toEqual([env.ida.id, env.tom.id]);
    expect(picture?.kind).toBe("picture");
    expect(picture?.versions).toEqual([]);
  });

  it("describes only the speaker in the close-up crop of a picture of two people", () => {
    env.save(testShot("Medium shot of Ida and Tom", [env.ida, env.tom], env.ida));
    env.approveScript();
    env.draw();
    runCommand({ db: env.db }, "scripts.setShotFraming", {
      framing: "closeup",
      shotId: env.shots()[0]?.id,
    });
    recordAll("en");
    const prompt = planTakes(env.db, env.episode.id)[0]?.versions[0]?.plan?.prompt ?? "";
    expect(prompt).toMatch(/^Close-up of a woman/);
    expect(prompt).not.toContain(" and a man");
  });

  it("warns, and says how to split, when two people speak in a shot", () => {
    env.save(
      testShot("Medium shot of Ida and Tom", [env.ida, env.tom], env.ida, env.tom),
      testShot("Close-up of Ida", [env.ida], env.ida),
    );
    env.approveScript();
    env.draw();
    const [two, one] = planTakes(env.db, env.episode.id);
    expect(two?.warning).toContain("Tom also speaks in this shot");
    expect(two?.warning).toContain("Ida is seen speaking");
    expect(two?.warning).toContain("scripts_splitShotBySpeaker");
    expect(one?.warning).toBeNull();

    runCommand({ db: env.db }, "scripts.setShotSpeaker", {
      shotId: two?.shot.id,
      speaker: env.tom.id,
    });
    const [chosen] = planTakes(env.db, env.episode.id);
    expect(chosen?.speaker).toBe(env.tom.id);
    expect(chosen?.warning).toContain("Ida also speaks in this shot");
    expect(chosen?.warning).toContain("Tom is seen speaking");
  });

  it("reports missing picture and missing recording before making a take", () => {
    env.save(testShot("Close-up of Ida", [env.ida], env.ida));
    env.approveScript();
    saveSpeech(env.db, env.story.id, { language: "en", mode: "recording", spokenIn: "en" });

    expect(planTakes(env.db, env.episode.id)[0]?.versions[0]?.waitingFor).toContain(
      "Approve the picture",
    );
    env.draw();
    expect(planTakes(env.db, env.episode.id)[0]?.versions[0]?.waitingFor).toContain(
      "Approve the recording",
    );
  });
});
