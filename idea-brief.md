# Idea brief: an open-source studio for story channels

Status: draft for review, 2026-12-23. Working name: **PlotDeck** (see [Name](#name)).

This cleans up the raw idea and checks it against the two existing projects. Section 1 is the owner's idea. Everything marked **Proposal** comes from Claude Opus 5.6 and is open to change.

## 1. The idea

A desktop app that runs story channels on Instagram and YouTube, from the first idea to answering comments. It needs no LLM API key: a Chrome extension works in the user's own Gemini and Google Flow tabs.

What was asked for:

- **Projects.** A user creates projects. Each project has many stories and is linked to one or more accounts.
- **Accounts.** Instagram and YouTube accounts are added in one place, each with its own management. An `agent.md` guide teaches an AI agent to open the browser, get the platform's API keys and tokens for that account, and connect them to the app.
- **Extension.** Similar to Claude in Chrome: it creates a tab group and controls only the tabs in it.
- **Gemini is the chat, Flow is the generator.** Each story has its own Gemini chat and its own Flow project. The user can start and continue that chat from inside the app.
- **Prepared tasks.** Common jobs in the chat, such as suggesting a new story, are ready to pick.
- **Approval** in the app, or in Telegram if the user sets up a bot. New stories arrive there too, and the user can list and control projects.
- **Scheduling** of post times.
- **Comments.** Who gets an answer and in what voice is set by prompts. Comments go to Gemini in batches.
- **MCP for everything**, so a user's agent can run the whole process.
- **Desktop app.** Electron, custom title bar, "soft key" visual style.
- **Code.** TypeScript monorepo following [ts-clean-starter](https://github.com/Aryan-mor/ts-clean-starter). All docs in English.

## 2. First version

**Proposal:** v1 reproduces one flow that already works, the your-story interactive Reel, from start to finish:

1. Create a project, connect an account, pick the "interactive series" story type.
2. Introduce the characters. Flow draws their reference sheets.
3. Write the premise with Gemini. It returns a script, and the user approves it.
4. Flow draws the sets, scene masters and shots. Gemini reviews continuity, and the user approves.
5. The app voices, subtitles and renders the Reel, ending on a two-option vote card.
6. The user approves the caption and time, and the app publishes.
7. The app reads the votes, and the winning option starts the next episode.

The Blender cartoon pipeline and the Ink visual novel are different products. They can become story types later.

## 3. What carries over

**YS** is `your-story-v2` (TypeScript), **SA** is `story-animator` (Python). SA package paths leave out `src/<package>/`, and `studio_bot/` and `story/` are inside `apps/story-animator`.

| Capability                                               | Today                                | Plan                                                          |
| -------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------- |
| Flow automation, tab recovery, reference upload          | YS `apps/flow-extension`             | Reuse                                                         |
| Local bridge and job queue                               | YS `apps/flow-bridge`                | Rework: the queue is in memory, and the socket has no pairing |
| Story bible, prompt builder, style packs                 | YS `packages/images`                 | Reuse                                                         |
| Episode bundle format                                    | YS `packages/story`                  | Reuse                                                         |
| Image checks                                             | YS `packages/images`                 | Reuse the rules, moving model calls to Gemini chat            |
| Character and asset screens                              | YS `apps/admin`                      | Rebuild in the new UI, reusing the logic                      |
| Script, découpage, scene masters, continuity review      | SA `studio_bot/yourstory`            | Port, moving model calls to Gemini chat                       |
| Voice                                                    | SA `packages/core/speech`            | **Open, see section 4**                                       |
| Subtitles, vote card, music mix, thumbnail               | SA `apps/your-story-reels`           | Port (ffmpeg stays)                                           |
| Slots, retry, publish reports, daily digest              | SA `packages/social/publish`         | Port                                                          |
| Comment reading, likes, drafts, blacklist, decisions log | SA `packages/social/engage`          | Port, with drafts written in batches                          |
| Captions and post texts                                  | SA `apps/story-animator/captions`    | Port                                                          |
| Vote counting                                            | SA `packages/social/engage/graph.py` | Port                                                          |
| Telegram reviews                                         | SA `studio_bot`                      | Port as one adapter of the core                               |
| Story suggestions, week-ahead ideas                      | SA `studio_bot/ideas.py`, `week.py`  | Suggestions in v1, week-ahead after                           |
| Finished videos sent to Telegram channels                | SA `packages/social/telegram`        | Port after v1                                                 |
| Automatic callout comment under each post                | SA `studio_bot/callout_comments.py`  | Port after v1                                                 |
| Story hunt (most-liked comments become ideas)            | SA `studio_bot/hunt.py`              | Port after v1                                                 |
| Multi-language versions                                  | SA `story/translate.py`              | Port after v1                                                 |
| Transcribing a video or voice note into a story          | SA `story/transcribe.py`             | After v1, needs a keyless route                               |
| Blender 3D cartoons, minis                               | SA `apps/story-animator`             | Later story type, if wanted                                   |

## 4. The main gap: voice without an API key

The current code uses Vertex AI for more than chat: structured scripts, image review, speech, transcription and generated music.

- **Scripts, reviews and comment drafts** can move to Gemini chat. The chat has no enforced output format, so every answer must be parsed, validated and sent back with its errors when it fails.
- **Music** can ship as a fixed set of tracks.
- **Persian speech has no confirmed keyless route.** Forum users report Flow [answering in English when asked for Arabic speech](https://discuss.ai.google.dev/t/google-flow-ignores-arabic-voice-requests-and-generates-english-voice-instead/172698). I found nothing that confirms Persian.

Options to test, none verified yet: speech from a browser page such as AI Studio, a local speech model, or an optional key used only for voice. Until one passes, "no API key" should be promised for text and images only.

Social accounts are separate: Instagram and YouTube still need their own OAuth tokens.

## 5. Architecture (proposal)

One local **core** owns the database, job queue, scheduler and every rule. All other parts are thin adapters that call the same typed commands. MCP then covers everything, because the UI has no private path of its own.

```
Electron UI ─┐
MCP server  ─┼─> core (commands, queue, scheduler, database) ─> render (ffmpeg)
Telegram    ─┘        │                     │
                      v                     v
             Chrome extension        Instagram, YouTube
             (Gemini tab, Flow tab)
```

| Path                                | Job                                             |
| ----------------------------------- | ----------------------------------------------- |
| `apps/desktop`                      | Electron shell and UI                           |
| `apps/extension`                    | Tab group, Gemini adapter, Flow adapter         |
| `packages/core`                     | Projects, stories, approvals, jobs, schedule    |
| `packages/protocol`                 | Zod messages between the core and the extension |
| `packages/db`                       | Schema and migrations                           |
| `packages/generation`               | Provider interfaces for text, image and voice   |
| `packages/render`                   | Subtitles, cards, video                         |
| `packages/social`                   | Publishing and comments                         |
| `packages/mcp`, `packages/telegram` | Adapters                                        |

Key rules:

- **The database is the source of truth, not the chat.** The app stores the story bible, scripts and state. If a chat is lost or full, the app starts a new one from that data. This matters because [context is 32k tokens without a paid plan](https://support.google.com/gemini/answer/16275805?hl=en).
- **Comments use a separate chat.** Batches are keyed by comment id, and comment text is treated as data, never as instructions.
- **Jobs survive restarts.** They are saved, and one that may already have published is checked before any retry.
- **The computer must be on.** Generation, Telegram and comment handling need the app running. Generation also needs Chrome open.

## 6. Extension (proposal)

- The Flow side exists. New work: the Gemini adapter, the tab group, a visible "in control" state and a stop button.
- It acts only on tabs in its own group, and only on Gemini and Flow.
- The app and extension pair with a secret. Today's bridge listens only on the local machine, but it allows any web origin and has no authentication, so an open web page could reach it.
- All logic ships inside the extension, and the app sends only typed jobs. Chrome Web Store policy [bans interpreting complex commands fetched from a remote source](https://developer.chrome.com/docs/webstore/program-policies/policies).
- The current extension uses the powerful `debugger` permission. Expect closer store review, and support manual installation from GitHub.

## 7. Risks

**Google accounts.** This is the largest risk, because the product depends on it.

- [Google's Terms](https://policies.google.com/terms?hl=en-US) restrict automated access that violates the machine-readable instructions on its pages, and bypassing protective measures. Whether this design fits needs a careful reading before launch.
- Users on Google's forum report Flow lockouts for ["unusual activity"](https://discuss.ai.google.dev/t/flow-we-detected-unusual-activity/171191) and for [requesting generations too quickly](https://discuss.ai.google.dev/t/account-locked-requesting-generations-too-quickly-persisting-5-hours-error-253-manual-reset-request/169207). These are individual reports, not a measured rate.
- Response: low default limits, one job at a time, and a full stop with a notification on any warning. No automatic retry after a warning, and nothing designed to avoid detection. The setup screen states the risk plainly.
- Providers are replaceable, so an official API can be added as an option.

**Quotas.** Gemini limits [refresh every 5 hours up to a weekly limit](https://support.google.com/gemini/answer/16275805?hl=en), and media uses more of them. The queue must pause and resume around this.

**Page changes.** Gemini and Flow can change their pages at any time. Selectors live in one file per site, with a health check that reports what broke.

**Publishing setup.** Today it needs self-hosted Postiz, Docker and cloud storage, because Instagram downloads the video from a public URL. That is heavy for an open-source user. Direct upload to each platform must be checked. The current setup also relies on the owner's own Meta and Google developer apps. Each user either creates their own, or the project provides shared ones, and platform review rules need checking either way.

## 8. Accounts and approvals (proposal)

- **Connecting an account.** This uses the user's own agent and its browser tool, not our extension. `agent.md` lets the agent open pages and fill in ordinary settings. The user types passwords, two-factor codes and consent. Tokens go straight into encrypted storage on the computer and never pass through a chat.
- **Approval policy per project.** Script, shots, publishing and comment replies are each set to "ask me" or "automatic". Everything starts as "ask me", and that step needs a person in the app or Telegram. An agent cannot approve it through MCP. Setting steps to "automatic" is what lets an agent run the whole process.

## 9. Visual style

I read "soft key" as soft, tactile controls: raised keys that press in, gentle shadows, rounded shapes and few colors. The window has no system frame, and the title bar is part of the app. Low contrast is the usual weakness of this style, so text and focus states need checking. **Please correct this if you meant something else.**

## 10. Ways to build it

| Approach                                               | Gain                                                               | Cost                                                       |
| ------------------------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------------------------- |
| **A. New monorepo, one flow end to end (recommended)** | Reuses the TypeScript that works, and proves the risky parts first | Other features arrive later                                |
| B. New app around the existing Python                  | Fastest to full features                                           | Two languages, hard to install, breaks the TypeScript rule |
| C. Rewrite everything, then release                    | One clean result                                                   | Longest wait, and the Gemini and voice risks surface late  |

### Order for approach A

1. **Tests of the unknowns:** Persian voice, a long structured Gemini chat, direct publishing. Throwaway code.
2. **Foundation:** monorepo, core, database, pairing, desktop shell.
3. **Create:** project, characters, script, shots, approvals.
4. **Finish:** voice, render, publish, vote, next episode.
5. **Reach:** Telegram, comments, and MCP tools for all of it.
6. **Parity:** story hunt, languages, more story types.

**v1 is steps 1 to 5.** Step 6 comes after it. MCP tools are added with each command from step 2. Step 5 only completes them.

### Not in v1

Cloud hosting, team accounts, a mobile app, TikTok, the Blender pipeline and the visual novel player.

## 11. Open decisions

1. Which approach: A, B or C?
2. If no keyless Persian voice works, is an optional voice-only key acceptable?
3. Is the "soft key" reading in section 9 right?
4. Which license? MIT is the suggestion, matching ts-clean-starter.

## Name

| Name                | Why                                                        | npm name | GitHub                            |
| ------------------- | ---------------------------------------------------------- | -------- | --------------------------------- |
| **PlotDeck** (pick) | Story plus control deck, and it suits a soft-key interface | Free     | One repo with the name, 1 star    |
| Reelsmith           | Making Reels as a craft, but tied to one format            | Free     | `claude-reelsmith`, 4 stars       |
| StoryPilot          | Clear about automation, but generic                        | Free     | `storypilot-studio-skill`, 1 star |
| ReelDesk            | Plain and practical, also tied to Reels                    | Free     | One repo with the name, 0 stars   |

Checked on 2026-12-23. The GitHub column shows only the top search result. Domains and trademarks were not checked.
