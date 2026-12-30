import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { storyLanguage, type Language } from "@packages/db/episodes/languages";
import { findScript, type SavedShot, type Script } from "@packages/db/scripts/query";
import { findScriptVersion, type ScriptVersion } from "@packages/db/scripts/version-query";
import { mustFindEpisode } from "../episodes/must-find-episode";

export const sourceLanguageOf = (
  language: Language | null,
  question: string | undefined,
  hook = "",
): Language => storyLanguage(language, question !== undefined && question !== "" ? question : hook);

export const sourceLanguage = (db: Database, episodeId: EpisodeId): Language => {
  const { language } = mustFindEpisode(db, episodeId);
  const script = findScript(db, episodeId);
  return sourceLanguageOf(language, script?.question, script?.hook);
};

const overlayShot = (shot: SavedShot, version: ScriptVersion): SavedShot => ({
  ...shot,
  lines: shot.lines.map((line, position) => {
    const extra = version.lines.find(
      (candidate) => candidate.shotId === shot.id && candidate.position === position,
    );
    if (!extra) {
      throw new Error("Some lines of this language are missing. Write them again first");
    }
    return { ...line, style: extra.style, text: extra.text };
  }),
});

/** The source script, or that script with the spoken words of an extra language. */
export const findSpokenScript = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
): Script | undefined => {
  const script = findScript(db, episodeId);
  if (!script) {
    return undefined;
  }
  if (
    language ===
    sourceLanguageOf(mustFindEpisode(db, episodeId).language, script.question, script.hook)
  ) {
    return script;
  }
  const version = findScriptVersion(db, episodeId, language);
  if (!version) {
    return undefined;
  }
  return {
    ...script,
    approvedAt: version.approvedAt,
    hook: version.hook,
    options: [...version.options],
    question: version.question,
    teaser: script.ending === "to_be_continued" ? version.teaser : "",
    scenes: script.scenes.map((scene) => ({
      ...scene,
      shots: scene.shots.map((shot) => overlayShot(shot, version)),
    })),
  };
};
