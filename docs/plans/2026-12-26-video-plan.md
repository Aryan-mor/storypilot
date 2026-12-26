# The video step: implementation plan

Date: 2026-12-26. Builds [the video step](2026-12-26-video.md), which the owner approved.

## How to work

- A branch `feat/video` in its own worktree, because the owner's `pnpm dev` runs in the main checkout.
- One commit for each step, in order. Push only when the owner asks.
- Write the test first where a step lists tests.
- A step is done when `pnpm lint`, `pnpm check-types`, `pnpm format:check` and `pnpm test` pass, and `graphify update .` has run.

## 1. Real sound

No product code.

1. The owner backs up the app's database. With a real Google or Vertex key, the owner presses "Record all" in the Voice tab, presses Stop once the long scene is saved, and closes the app. Stop loses the part being recorded at that moment, which may be paid for already.
2. A throwaway script outside the repo runs `cutRecording` on a copy of the database and recordings, and reports for each file whether its lines were found.

If long scenes mostly fail, stop and look again at the choice to check after recording. Steps 2 and 3 do not depend on the result.

## 2. The vote part

`feat: record the vote card`

- `packages/core/package.json`: add `@packages/render`. Commit `pnpm-lock.yaml` with it.
- New `packages/core/src/video/vote-card.ts`:
  - `voteCard(script)`: the `Card`, with actions `like`, `comment`, `share` by position.
  - `storyLanguage(language, question)`: the language, or `fa` when an empty one has Arabic letters in the question, else `en`.
- `packages/core/src/voice/voice-parts.ts`: after the scenes, add the part "Vote": narrator, `cardNarration(voteCard(script), …)`, style "friendly and lively, inviting viewers to vote". Its language is `storyLanguage`, and it waits for the approved script like the others.
- **Tests** (`recorder.test.ts`): the part is last, has the narration, and gets a new key when an option changes. Update the tests that count parts, also in `packages/mcp`.
- `voice-commands.ts`: the description of `voice.get` names the vote part, because agents read it.

## 3. Saving per line

`feat: keep each recorded line`

- `packages/voice/src/speak-scene.ts`: `Scene.lineByLine` makes one group per line. `speakScene` takes `onRecording`, and awaits it after each file. The result stays the same, so the voice sample does not change.
- `packages/db/src/recordings/query.ts`: `saveRecordingFiles(db, episodeId, id, files)` changes only the files of that row, not its approval. `finishDraft(db, episodeId, key)` moves the draft to the real key and removes the draft row, in one transaction. No migration.
- `packages/core/src/voice/recording-files.ts`: save one file under `<id>-<number>`, instead of all at once.
- `packages/core/src/voice/recorder.ts`:
  - Files go to the draft row, under `<key>:new`. When they speak every line, `finishDraft` makes it the recording.
  - A file that arrived is saved, also after Stop, unless the episode is gone.
  - `record(episodeId, key, mode)` with `mode` `continue` or `again`. Continue records the missing lines of the draft, with `lineByLine`. Again starts a new draft, and stays line by line when the files before were one for each line.
  - "Record all" continues drafts of parts that have no recording.
- `voice-parts.ts`: a part gets `draftLines`, how many lines its draft has. `recording` stays complete, so approval, "Approve all", the player and the step count stay as they are. Only this function reads the rows.
- `apps/desktop`: `createChosenSpeaker` passes `onRecording` through. `recordInputSchema` gets `mode`. `voice-part.tsx` shows "3 of 8 lines" with **Continue** and **Record again**.
- **Tests:** a failure at the third line keeps two files; Continue asks only for the rest; a failed "Record again" keeps the approved recording; `speakScene` calls `onRecording` for each file and splits with `lineByLine`.
- Known limit: a changed service or narrator voice before Continue mixes two voices in one part.

## 4. Check and line by line

`feat: check that recorded lines can be told apart`

- `packages/db/src/recordings/recording-file.ts`: `isUnclear: z.boolean().optional()`.
- New `packages/core/src/voice/check-recording.ts`: for each file with more than one line, run `cutRecording`; `undefined` sets `isUnclear` through `saveRecordingFiles`. An error (no ffmpeg) changes nothing. The recorder takes the cut function as an option, so its tests need no ffmpeg.
- `recorder.ts`: check after a part is complete. The mode `lineByLine` records that part line by line.
- `voice-parts.ts`: a recording gets `isUnclear`, and approving refuses it. One function says whether a part is ready (approved and not unclear), and both `episode-steps.ts` and the video use it.
- `voice-panel.tsx`: "Approve all" leaves unclear parts out, because one of them would fail the whole click.
- `apps/desktop`: `recordInputSchema` takes the mode `lineByLine`. The part shows why it cannot be approved, and its menu offers **Record line by line** whenever a file has more than one line.
- **Tests:** an unclear file is marked and the approval stays, but the part is not ready; a throwing check marks nothing; "Record all" goes on; line by line replaces the recording and needs approval.

## 5. Render: stop and progress

`feat(render): stop a video and report its progress`

- `ffmpeg.ts`: take a `signal` and give it to `spawn`. Settle on `close`, so no process still holds a file, and do not report a stop as "Is it installed?".
- `render-reel.ts`: take `signal` and `onPiece(done, total)`. One failed piece stops the others, and `renderReel` rejects only after all have ended. Copy the fonts with `readdir`, `readFile` and `writeFile`, which should also work from inside the packed app. Step 7 proves it.
- **Tests:** a stopped render rejects and leaves no process writing. Make one video with `pnpm --filter @packages/render sample`, with the longest allowed question and three longest options, and look at it.

## 6. Video job and tab

`feat: make the video of an episode`

`packages/core/src/video/`:

| File              | Job                                                                 |
| ----------------- | ------------------------------------------------------------------- |
| `collect-reel.ts` | What is missing; the `Reel`, the clips for each shot and the key    |
| `video-files.ts`  | `videos/<episode id>/<key>.mp4`, the work folder, removing old ones |
| `video-maker.ts`  | One job: state, progress, Stop, like `createVoiceRecorder`          |

- Pictures come from `listDrawable` in the order of the shots, lines and motions from `findScript`, sound from `listVoiceParts`. The key uses `keyOf` of `storyboard.ts`.
- The maker takes `renderReel` and `cutRecording` as options for its tests.
- `apps/desktop`:
  - `shared/video.ts`, `shared/video-channels.ts`, the broadcast and the preload entry `window.storypilot.video`: `read`, `make`, `stop`, `open`, `show`, `onState`. Each takes an episode id, never a path.
  - `main/video/video-handlers.ts`, wired in `start-core.ts`: leftover work folders removed at start, `stop` on `will-quit`.
  - `electron.vite.config.ts`: copy the fonts next to the main bundle, as the migrations are.
  - `renderer/src/features/video/`: `video-panel.tsx` and `use-video-state.ts`.
  - `episode-steps.ts`, `episode-page.tsx`, `router.tsx`: the Video step, and `firstOpenStep` falls back to it.
- **Tests:** the list of what is missing; lines reach the right shot when a part ends inside one; the key changes with a picture, motion, recording or option; a failure and Stop leave no work folder; a deleted episode gets no file.
- Try it in the running app with a copy of the data.

## 7. Installer

`fix:` only if something fails.

`pnpm --filter @apps/desktop build:installer`. Install it, make a video, and check the Persian text on the card and the message without ffmpeg.

Then update "Where we are" in the [design](2026-12-23-storypilot-design.md).
