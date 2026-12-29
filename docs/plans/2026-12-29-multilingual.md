I’ll confirm how this app opens SQLite and which consistent backup API it can use, then write the final plan with A–F.AGREED

# Multilingual episode versions (final)

Worktree only: `D:\projects\storypilot-multilingual` (`feat/multilingual`, based on `d9deab7` / 0.1.9). Do not commit. Do not install anything over the running app. Do not touch live app data or `D:\projects\storypilot`.

## Goal

One episode, one approved source script, one set of pictures. A second language (typically Persian after English) gets editable colloquial lines, its own approval, voices, recordings, timing, video, and publish text. Existing single-language episodes keep working. Source recording keys stay byte-identical.

## Current model

- Language lives on `episodes.language` (`fa` | `en` | null). One `scripts` row holds hook, question, options, approval. `shot_lines` PK is `(shot_id, position)`.
- Pictures, looks, places, and sheets are not language-keyed. Shot keys hash English picture words, time, and reference sheets.
- Scene recording keys use raw `episodes.language` (may be null). Vote keys use `storyLanguage`. Narrator voice is not in the key.
- `findVideo` falls back to the newest mp4 in the folder. `keepVideo` deletes every other mp4.
- `episode_texts` is one row per episode. `episode_posts` PK is `(episode_id, channel_id)`.
- Script options today: min 2, max 3. Zero-option endings are unsupported.
- `openDatabase` uses `node:sqlite` `DatabaseSync`. That API has **no** backup method. SQLite here is 3.54.1. `VACUUM INTO` is the consistent live backup.
- ffmpeg is on PATH: 9.0 gyan full, with libass, HarfBuzz, FriBidi. Font: `packages/render/assets/fonts/Vazirmatn-ExtraBold.ttf`.
- Music: `collectReel` never sets `reel.music` today, but `renderReel` mixes music to `timeline.totalFrames` when music is present. Mix length must follow **that language’s** timeline.

## Storage

Keep source rows in place: `episodes.language`, `scripts`, `shot_lines`, `characters.voice`.

Add:

- `script_versions`: `(episode_id, language)`, hook, question, options, `approved_at`, `needs_review`
- `script_version_lines`: `(episode_id, language, shot_id, position)`, text, style
- `character_voices`: `(character_id, language)`, voice
- Rebuild `episode_texts` PK to `(episode_id, language)`
- Rebuild `episode_posts` PK to `(episode_id, channel_id, language)`

Do not copy source spoken text into `script_versions`. Do not auto-fill extra-language character voices.

```mermaid
flowchart TD
  episode[Episode]
  sourceScript[Source script and shot_lines]
  pictures[Shared pictures]
  extra[Extra language lines]
  rec[Recordings per language]
  videoA[Video language A]
  videoB[Video language B]
  episode --> sourceScript
  episode --> pictures
  episode --> extra
  sourceScript --> rec
  extra --> rec
  pictures --> videoA
  pictures --> videoB
  rec --> videoA
  rec --> videoB
```

---

## Final corrections A–F

### A. Consistent backup before migrate

Do **not** copy `storypilot.db` plus `-wal`/`-shm` as separate files.

In `openDatabase`, after opening the connection and **before** `migrate`:

1. If the database file is new/empty, skip backup.
2. If the multilingual migration is already applied, skip backup.
3. If it is pending and `storypilot.db.before-multilingual` already exists from an earlier attempt, keep that file (do not overwrite a pre-migration snapshot with a half-migrated DB).
4. Otherwise run SQLite’s own backup on the open connection:  
   `VACUUM INTO '<userData>/storypilot.db.before-multilingual'`  
   (`node:sqlite` has no backup API; better-sqlite3 is not used.)
5. If `VACUUM INTO` fails, close the DB, **do not migrate**, and throw so the app reports the error.

`VACUUM INTO` requires the target not to exist. Test on a **temp** database only: pending migration creates a readable backup with the old schema; a forced backup failure leaves the original unmigrated.

Detect “pending” from the migrator journal table (Drizzle’s applied-migrations table) vs the multilingual folder name.

### B. Avoid `language ''` in live tables

Cleaner than a sentinel `''`:

**SQL migrate**

- Rebuild `episode_texts` / `episode_posts` with the new PKs.
- Copy only rows whose `episodes.language` is already `en` or `fa`.
- Copy rows of episodes with **NULL** language into pending tables `pending_episode_texts` and `pending_episode_posts` (same payload columns, **no** language column). Posts keep `link`, `state`, `post_id`, `upload_id`, `video_key`, and every other current field.

**JS adopt, every open, idempotent**

- For each pending text/post, resolve `storyLanguage(null, question)` (`fa` if the question has Arabic letters, else `en`; no script → `en`).
- Insert into the real table if that PK is not already there.
- Delete the pending row.
- Drop pending tables when empty.
- Crash between migrate and adopt: pending rows remain; next start finishes the copy.

**Reads**

- App queries read only `episode_texts` / `episode_posts`.
- Language is parsed with `LANGUAGES` (`fa` | `en`). Pending tables are used only by adopt.
- Code never treats a missing/pending language as a real language.

SQLite cannot run `\p{Script=Arabic}`; that is why NULL language is resolved in JS, not SQL.

### C. Source script replacement

Keep Persian lines by **position** when the new source has the same shot count and the same line count in each shot, in order. Remap onto the new shot ids. Set `needs_review`. Clear extra-language `approved_at`.

Also clear that approval when a **speaker at a position changed**, even if structure matches. Keep the Persian text; the owner must review.

Drop the Persian version only when shot count or any shot’s line count/order changed. Keep hook/question/options when option count is unchanged; otherwise drop vote text.

Same rule for Ask for changes and `scripts.save`.

### D. Everything after voiceover

Covered, per selected language:

- **Subtitles:** that language’s lines, timed from that language’s clips (`lineCues` / `buildTimeline`).
- **Hook:** extra-language `script_versions.hook`, or source `scripts.hook`.
- **Vote card:** that language’s question/options, `CARD_WORDS[language]`, Persian digits for `fa`.
- **Music mix:** if `reel.music` is set, `soundFilter` / `finish` use **that reel’s** `timeline.totalFrames`. Persian video duration comes from Persian clips. Do not reuse source timing. (`collectReel` still does not attach music today; the mix path must still be language-timeline-safe.)
- **Cover frame:** picker opens that language’s video; `coverMs` is stored on that language’s `episode_texts` row.
- **Video files:** `{language}-{key}.mp4`; legacy `{key}.mp4` only for the source language.
- **Publish text:** title/caption/hashtags per language; posts store `language`. This work does not schedule or post.
- **MCP:** version get/save, voice.get with language, publish text with language. Approvals, chat rewrite, record, make video, schedule stay non-commands.

### E. Explicit tests

1. **Migration:** 0.1.9-shaped temp DB with NULL and set language, texts, posts with all fields (`link`, `state`, `post_id`, `upload_id`, `video_key`, …). After migrate + adopt: fields kept, language resolved, pictures/recordings unchanged. Backup exists and opens as the old schema. Backup failure skips migrate.
2. **Recording keys:** fixtures with `language` null / `en` / `fa`. Source `listVoiceParts` keys byte-identical to today’s algorithm; existing approvals still match, including vote keys via `storyLanguage`.
3. **Second language, same pictures:** save/approve Persian lines; `episode_pictures` rows and picture files unchanged; picture queue not started; shot keys unchanged.
4. **Persian render:** ASS/card unit tests; real short Persian sample with bundled fonts if ffmpeg is on PATH (it is, here); extract frames for hook/subtitle, mixed English/digits, vote card; inspect shaping, bidi, overflow.
5. **Video lookup/keep:** English lookup never returns the Persian file; legacy `{key}.mp4` still found for source; making Persian leaves English; `isCurrent` and publisher check are per language.
6. **Timing:** longer Persian clips → longer Persian timeline; English timeline unchanged; cover picker uses that language’s video length.

### F. Scope of the work

Implement only in `D:\projects\storypilot-multilingual`. Do not commit. Do not install over the running app. Do not open or migrate live `%APPDATA%` StoryPilot data. Tests use temp DBs and temp video folders.

---

## Earlier decisions that still stand

**findVideo / UI / publisher**

- New files `{language}-{key}.mp4`. Legacy `{hex}.mp4` belongs only to the source language.
- Lookup: wanted prefixed file; else legacy if source; else newest file **of that language only**; never the other language.
- `keepVideo` deletes only older files of the same language.
- `video.read/make/open/show`, episode Video status, Publish panel, and publisher `Approval` all take `language`. Publisher uploads that language’s path only if that language’s `isCurrent` and key match.

**Recording keys (source, byte-identical)**

```text
sceneKey = keyOf(["voice", episodes.language ?? "", ...speaker, voice ?? "", style, text], [])
voteKey  = keyOf(["voice", storyLanguage(language, question), ...], [])
```

Source character voice remains `characters.voice`. Extra-language keys use `"fa"` / `"en"` and that language’s lines and voices.

**Voices**

- Source: unchanged (`settings.voice`, `characters.voice`).
- Persian: **block** recording until a Persian narrator voice and each speaking character’s Persian voice are chosen. Visible notes. No silent fallback to the English-chosen voice.
- Do not copy narrator or character voices onto the other language.

**Persian lines**

- UI-only chat rewrite on the chosen chat service; colloquial, similar length, same structure.
- Agents may `scripts.saveVersion`. Owner edits every line. Approval is UI-only.

**Zero vote options:** not supported today; out of scope.

**Look-reference overlap** on `D:\projects\storypilot` (uncommitted): character table/commands/UI, `script-limits.ts`, `script-prompt.ts`, `mcp-link.test.ts`, design doc. That checkout has `20261229151425_look_reference`. If it lands first, generate multilingual **after** it. Never edit a released migration.

---

## Numbered implementation steps

1. `openDatabase`: pending-migration check, `VACUUM INTO` backup, fail closed; temp-DB backup tests.
2. Generate multilingual migration; SQL rebuild texts/posts for known languages; pending tables for NULL language; overlay tables; strip `PRAGMA foreign_keys`.
3. Idempotent `adoptSourceLanguage` on every open; migration test (point E1).
4. Overlay queries; source `findScript` unchanged for pictures, ending, storyboard.
5. Source `listVoiceParts` keys unchanged; test E2.
6. Extra-language save/edit; keep-or-drop on source replace; speaker-change clears approval; UI-only approve.
7. Chat rewrite + Persian line editor.
8. Per-language voices with Persian recording blocked until chosen.
9. Record/approve per language; line-by-line default.
10. Language-aware video files, maker, UI, publisher; tests E5.
11. `collectReel` / timeline / subtitles / hook / card / music mix / cover per language; test E6.
12. Publish text and posts per language; MCP tools; no scheduling.
13. Persian ASS tests + real sample render and frames; test E4. Second-language picture test E3.
14. `pnpm lint`, `pnpm check-types`, `pnpm format:check`, `pnpm test`. No commit.

## Files expected to change

- `packages/db/src/database.ts` and a backup helper
- `packages/db` script/post/character query and new version tables
- `packages/db/migrations/<timestamp>_multilingual/`
- migration / backup tests
- `packages/core` scripts, voice, video-files, video-maker, collect-reel, publish, commands
- `packages/voice/src/settings.ts`
- `packages/render` tests; wrap tweaks only if frames overflow
- `packages/mcp/src/mcp-link.test.ts`
- desktop shared channels, handlers, preload, episode/script/voice/video/publish/character UI
- `docs/plans/2026-12-23-storypilot-design.md`

Out of scope: app UI translation, languages other than `en`/`fa`, regenerating pictures, endings with no vote, counting votes, actually publishing.
