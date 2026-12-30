import { z } from "zod";
import type { Database } from "@packages/db/database";
import type { BackgroundSource, CoverState } from "@packages/db/episode-covers/cover-states";
import { approveEpisodeCover, findEpisodeCover } from "@packages/db/episode-covers/query";
import { episodeIdSchema, type EpisodeId } from "@packages/db/episodes/episode-id";
import { LANGUAGES, type Language } from "@packages/db/episodes/languages";
import type { PictureName } from "@packages/db/pictures/picture-name";
import { defineCommand } from "../define-command";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { resolveCoverTexts } from "./cover-texts";

const languageSchema = z.enum(LANGUAGES);

export interface EpisodeCoverView {
  approved: boolean;
  background: PictureName | null;
  backgroundSource: BackgroundSource | null;
  cover: PictureName | null;
  episodeLabel: string;
  hook: string;
  language: Language;
  problem: string | null;
  status: CoverState;
  title: string;
}

const toView = (db: Database, episodeId: EpisodeId, language: Language): EpisodeCoverView => {
  const row = findEpisodeCover(db, episodeId, language);
  const texts = resolveCoverTexts(
    db,
    episodeId,
    language,
    row ?? { episodeLabel: null, hook: null, title: null },
  );
  return {
    approved: row?.approvedAt !== null && row?.approvedAt !== undefined,
    background: row?.backgroundPicture ?? null,
    backgroundSource: row?.backgroundSource ?? null,
    cover: row?.cover ?? null,
    problem: row?.problem ?? null,
    status: row?.status ?? "idle",
    ...texts,
    language,
  };
};

export const EPISODE_COVER_COMMANDS = {
  "episodeCovers.approve": defineCommand({
    description:
      "Approve the finished cover of an episode, in one language, so publishing uses it. Any later change to its background or texts withdraws this again. Returns approved: false when there is no finished cover yet.",
    effect: "write",
    input: z.object({ episodeId: episodeIdSchema, language: languageSchema }),
    run: ({ db }, { episodeId, language }) => {
      mustFindEpisode(db, episodeId);
      return { approved: approveEpisodeCover(db, episodeId, language) };
    },
  }),
  "episodeCovers.get": defineCommand({
    description:
      "The cover of an episode in one language: the file names of its background and finished-cover picture, its title, episode label and hook (already filled with their defaults when never edited), its generation status, the last problem, and whether it is approved.",
    effect: "read",
    input: z.object({ episodeId: episodeIdSchema, language: languageSchema }),
    run: ({ db }, { episodeId, language }) => {
      mustFindEpisode(db, episodeId);
      return toView(db, episodeId, language);
    },
  }),
  "episodeCovers.list": defineCommand({
    description: "The cover of an episode in every language it can be told in.",
    effect: "read",
    input: z.object({ episodeId: episodeIdSchema }),
    run: ({ db }, { episodeId }) => {
      mustFindEpisode(db, episodeId);
      return LANGUAGES.map((language) => toView(db, episodeId, language));
    },
  }),
};
