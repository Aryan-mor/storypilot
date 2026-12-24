# StoryPilot design

Date: 2026-12-23. Status: draft, with the decisions below made.

StoryPilot is an open-source desktop app that runs story channels on Instagram and YouTube, from the first idea to answering comments. A Chrome extension works in the user's own Gemini and Google Flow tabs, so text and pictures need no API key. Only the voice uses one, from the service the user chooses.

## Decisions

Made by the owner:

- The name is StoryPilot.
- It is a new TypeScript monorepo that follows [ts-clean-starter](https://github.com/Aryan-mor/ts-clean-starter). All docs are in English.
- It is an Electron app with its own title bar and a "soft key" look. The UI starts from [shadcn-admin](https://github.com/satnaing/shadcn-admin).
- **Episodes are made of pictures with a voice.** Flow draws the pictures and the app turns them into a video. Flow video was tried and dropped because of its cost.
- **The user chooses the voice service** and adds its key. The owner's own test version uses Google Vertex AI.
- Gemini is the chat and Flow draws the pictures. Each story has its own Gemini chat and its own Flow project.
- **Flow is used directly, not through its agent.** The extension fills in the prompt, model, shape and reference pictures itself.
- **Pictures are photorealistic, and characters are made the way `your-story-v2` makes them.** See [Pictures](#pictures).
- Approvals happen in the app, or in Telegram if the user adds a bot.
- Everything is available through MCP, so a user's agent can run the whole process.

Everything marked **Proposal** below is a suggestion that can still change.

## What the user can do

- **Projects** hold many stories and are linked to one or more accounts.
- **Accounts** are Instagram and YouTube channels, each managed on its own. An `agent.md` guide teaches an AI agent to open the browser, get the platform's API keys and tokens, and connect them.
- **Stories** start in the Gemini chat, which the user can start and continue from the app. Prepared tasks, such as suggesting a new story, are ready to pick.
- **Schedule** sets the posting times.
- **Comments** are answered by prompts that say who gets an answer and in what voice. They go to Gemini in groups.
- **Telegram** receives new stories and can list and control projects.

## How an episode is made

The steps (**proposal**):

1. **Characters.** Flow draws an identity sheet for each one, then an outfit sheet from it. The user approves both and picks a voice.
2. **Script.** Gemini splits the story into scenes, shots and spoken lines. The user approves.
3. **Pictures.** Flow draws each place empty, then one picture per shot from the outfit sheets and the place. Gemini checks that faces, clothes and places match, and the user approves.
4. **Voice.** The app sends the lines to the voice service the user chose. The user can listen and redo a part.
5. **Video.** The app moves slowly over each picture for as long as its lines last. It adds subtitles, music and the vote card, all with ffmpeg on the user's computer.
6. **Publish.** The user approves the caption and time.
7. **Next episode.** The app counts the votes in the comments, and the winning option continues the story.

### Pictures

Making one picture is built: the extension and the Pictures card on the Connections page. Steps 1 and 2 below are in the app, on the page of each story. Steps 3 and 4 are not. They come from YS (`packages/images`, style `cinematic-realistic`) and were done by hand in Flow on 2026-12-23.

| Step              | Shape | Reference pictures, in this order       |
| ----------------- | ----- | --------------------------------------- |
| 1. Identity sheet | 16:9  | None                                    |
| 2. Outfit sheet   | 16:9  | The identity sheet                      |
| 3. Empty place    | 9:16  | None                                    |
| 4. Shot           | 9:16  | Outfit sheet of each person, then place |

- **A sheet** shows one person on a gray studio background: four full-body views, a large portrait and two smaller ones. The identity sheet uses plain gray sportswear, so a new outfit never changes the face.
- **The result.** Two people kept their face, clothes and place across four shots, judged by eye.
- **Cost.** Flow showed 0 credits for Nano Banana 3 at 2K on an AI Pro account.
- **Failures are common.** Five of ten pictures failed at first, without a charge, and all worked on a retry. The extension gives up after three failures.
- **Who presses the button.** Flow ignores clicks from scripts on its button. Since commit `b0ccf93` the extension presses it through `chrome.debugger`, as YS did, and the user presses it only when that fails. This gets around a protection of Google and can put the account at risk, see [Risks](#risks). The first version left every press to the user. A paid API key would be the official automatic way.
- **A reference needs a file name with an extension.** Flow ignores a pasted file without one and says nothing.
- **The shape can change by itself** when a reference is added, so the extension sets and checks it last.
- **Say how close the camera is.** "From the waist up" alone gave a distant full-body picture. Naming the distance brought it closer.

YS also attaches a cropped close-up of each main character's face. That was not needed here and is not tested.

### Voice

Built: `packages/voice` and the Voice card on the Connections page. It uses the [AI SDK](https://ai-sdk.dev), so a new service is a small addition.

| Service          | Whole scene in one request | Tested                                 |
| ---------------- | -------------------------- | -------------------------------------- |
| Google Vertex AI | Yes, up to two speakers    | Yes, with real Persian speech          |
| Google AI Studio | Yes, up to two speakers    | Request only, no real key yet          |
| OpenRouter       | No, one request per line   | Request only, no real key yet          |
| OpenAI           | No, one request per line   | No, it shares its code with OpenRouter |
| Other            | No, one request per line   | With a local stand-in for a service    |

"Other" is any service with an OpenAI-style speech address, including one on the user's computer. OpenRouter also [offers ElevenLabs and more](https://openrouter.ai/docs/guides/overview/multimodal/tts).

**Persian test, 2026-12-23.** Five lines for two speakers went to `gemini-3.8-flash-tts` on Vertex AI in one request and came back as 16.8 seconds. A local speech-to-text model read back every word correctly. How natural it sounds needs a person's ear.

**Keys.** A key is encrypted with the operating system's key storage and never sent back to the UI. A saved key goes only to the service and address it was saved for. Plain http is allowed only on the same computer.

#### Google AI Studio limits

Limits were read in AI Studio on 2026-12-23, prices on [Google's price page](https://aistudio.google.com/docs/pricing).

|                      | Free                                  | Paid                                                           |
| -------------------- | ------------------------------------- | -------------------------------------------------------------- |
| Requests             | 3 a minute, 10 a day for each model   | Far higher                                                     |
| Price                | None                                  | $9 per million audio tokens, $18 from 2027-01-01               |
| One minute of speech | None                                  | About $0.014, then $0.027, at 25 tokens a second (an estimate) |
| Use of the content   | Google may use it, people may read it | Not used to improve products                                   |

- **Ten requests a day is the main limit.** A scene with up to two speakers is one request. A third speaker starts another. **Proposal:** keep every finished recording, so only changed parts are sent again.
- **The key is free only in a project without billing.** Limits belong to the project, not the key. The Voice card says so. Still to build: showing how many requests were sent today.
- **The free key is for speech only.** It allows no Nano Banana pictures, so pictures stay in Flow.
- **Europe needs a check before release.** [Google's terms](https://aistudio.google.com/docs/terms) allow only paid use when an app is made available to users in the EEA, Switzerland or the UK. Whether that covers an open-source app where users bring their own key is unclear. In those places, the paid rules on data also apply to free use.

### Video

Built: `packages/render`. It turns pictures, speech and a vote card into a 1080x1920 video at 30 frames a second. The app does not use it yet.

- **Finding the lines.** One recording holds a whole scene, and its longest pause can be inside a line. The script is known, so each line must end at the pause nearest to its share of the letters. When two pauses fit about as well, or none is near, the package does not guess and reports it, and the scene has to be recorded line by line. Tested on one real scene of five lines. Longer scenes have more pauses that fit about as well.
- **Pauses.** Silence around a line is cut, and pauses inside it are at most 0.35 seconds.
- **Pictures.** A picture stays for all its lines and moves without a jump between them.
- **Subtitles.** Up to four words at a time. Each sentence starts when it is spoken.
- **Vote card.** The question with two or three options, read aloud, over the last picture blurred.
- **Sound.** About -14 LUFS, the level SA uses for Instagram and YouTube. Music is optional, and the repo has none, because the license of SA's themes was not checked.
- **Speed.** The 25-second sample took between 21 and 42 seconds on the owner's computer.

Still to build: recording line by line when the lines cannot be found, the cover picture, cached recordings, and progress in the app.

### Why not video clips

Flow video was tested on 2026-12-23 with an AI Pro account. The result looked good, but the cost was too high for regular posting.

- A 20-second clip at 360p, the cheapest setting, used 20 credits. A one-minute film is 60 credits at 360p or 180 at 720p, before any repeats. AI Pro has [1,000 credits a month](https://support.google.com/flow/answer/16526234?hl=en).
- A clip made longer with Extend could only be downloaded at 360p, and Flow does not edit clips over 15 seconds.
- Whether the clip spoke correct Persian was not checked.

## Architecture (proposal)

One local **core** owns the database, job queue, schedule and rules. Every other part calls the same typed commands, so MCP covers everything the UI can do.

```
Desktop UI ─┐
MCP server ─┼─> core (commands, queue, schedule, database) ─> ffmpeg
Telegram   ─┘        │                     │
                     v                     v
            Chrome extension        Voice service,
            (Gemini tab, Flow tab)  Instagram, YouTube
```

| Path                           | Job                                 | State   |
| ------------------------------ | ----------------------------------- | ------- |
| `apps/desktop`                 | Electron shell and UI               | Started |
| `packages/ui`                  | Components and theme                | Started |
| `apps/extension`               | Tab group, Gemini and Flow          | Started |
| `packages/protocol`            | Messages between core and extension | Started |
| `packages/core`, `packages/db` | Projects, stories, approvals, jobs  | Started |
| `packages/voice`               | Speech through the chosen service   | Started |
| `packages/render`              | Moving pictures, subtitles, cards   | Started |
| `packages/social`              | Publishing and comments             | Planned |
| `packages/mcp`                 | Lets the user's agent run commands  | Started |
| `packages/telegram`            | Adapter of the core                 | Planned |

- **The database is the source of truth, not the chat.** If a chat is lost or full, the app starts a new one from the saved story.
- **Comments use a separate chat.** Comment text is data, never instructions.
- **Jobs survive restarts.** A job that may already have published is checked before any retry.
- **The computer must be on** for generation, Telegram and comments, with Chrome open for generation.

### Core and database

Built: `packages/core` and `packages/db`, with projects as the first commands.

- **Commands.** A command has a name, a description, an input schema and a function. The UI calls every command through one channel, and MCP offers the same list.
- **Database.** SQLite, through the driver built into Node, so nothing has to be compiled for Electron. Drizzle is pinned to `1.0.0-rc.6`, because the latest stable version has no driver for it. Move to 1.0 when it is out.
- **Migrations** run when the app starts. If one fails, the app says so and closes.

### Extension

Built: pairing, the connection, the tab group, making one picture in Flow and sending one message to Gemini. Next: a queue of pictures for a story.

- It creates a tab group and acts only on Gemini and Flow tabs inside it, with a visible "in control" state and a stop button.
- **Pairing.** The app shows a six-digit code that works once, for five minutes and five wrong tries. The user types it in the extension, and both sides save a secret. The app encrypts it. Chrome's storage does not, but web pages cannot read it.
- **Every connection starts with a proof from both sides**, made from the secret without sending it. The app goes first, so a program that takes the port while StoryPilot is closed gets nothing.
- **Only this computer and only the paired extension can connect.** The app checks the address of the extension, so websites are refused.
- **One browser at a time.** Pairing another one disconnects the first.
- **The port is fixed at 47650.** If another program uses it, the Connections page says so.
- **One picture.** The worker opens the story's Flow project, or StoryPilot's own one for tests, in a new tab of the group and passes the order to `flow-page.js` inside that page. A banner there shows the step and a Stop button. The result returns in parts that fit the 64 KiB message limit and is saved in the app's `pictures` folder.
- **One message.** The worker opens the story's Gemini chat, or a new one, and `gemini-page.js` writes the message, presses Send and waits for the code block of the answer. Each message starts with a short id, so an older answer is never taken for the new one. The message is sent once and never again by itself.
- **One job at a time.** A picture and a message to Gemini do not run together.
- **What Gemini looks like is in `src/gemini/page/selectors.ts`.** Gemini shows JSON as a tree without its text, so the app asks for a block marked as text, and the extension opens the Code tab when Gemini uses JSON anyway.
- **It stops instead of guessing.** Reasons are a missing button, a price other than 0 credits, another shape than asked, a closed tab or a lost connection. It never starts a picture again by itself. After a warning about limits or activity, nothing starts until the user looked at Flow.
- **What Flow looks like is in `src/flow/page/selectors.ts`.** Flow must be in English. A finished picture was recognized and saved on the real page. How a failed one looks has only been tested on a copy made for testing.
- **Reconnecting takes up to half a minute**, the shortest wait Chrome allows, or happens at once when the extension's popup is opened.
- All logic ships inside the extension, and the app sends only typed jobs. Chrome Web Store policy [bans running complex commands fetched from a remote source](https://developer.chrome.com/docs/webstore/program-policies/policies).

### MCP

Built: the server and the project tools.

- **It runs inside the app**, at `http://127.0.0.1:47651/mcp`, so the database has one owner. It works only while StoryPilot is open.
- **Off at first.** Turning it on makes a key, saved encrypted. Every request needs it. The user copies the setup from the Connections page, and the app's own UI never sees the key. The agent's settings file holds it as plain text.
- **Websites are refused**, even ones on this computer, and so are other host names.
- **Every command becomes a tool on its own.** Each command says whether it reads, writes or deletes, so the agent's app can ask the user first. StoryPilot does not ask.
- **Approvals must never become a command.** They need their own way in, which only a person can use.
- **The open page loads again** after an agent changes something.

### Approvals and accounts

- Each project sets every step to "ask me" or "automatic". Everything starts as "ask me", which needs a person in the app or Telegram. An agent cannot approve it through MCP.
- Account setup uses the user's own agent and its browser tool, not our extension. The user types passwords, two-factor codes and consent. Tokens go straight into encrypted storage and never pass through a chat.

## What carries over

**YS** is `your-story-v2` (TypeScript), **SA** is `story-animator` (Python). SA package paths leave out `src/<package>/`, and `studio_bot/` and `story/` are inside `apps/story-animator`.

| Capability                                                                                      | From                                        | Plan                                                 |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------- |
| Flow pictures, tab recovery, reference upload                                                   | YS `apps/flow-extension`                    | Reuse                                                |
| Bridge and job queue                                                                            | YS `apps/flow-bridge`                       | Rework: the queue is in memory and nothing is paired |
| Story bible, prompts, styles, image checks                                                      | YS `packages/images`                        | Reuse                                                |
| Script, shot planning, scene masters, continuity                                                | SA `studio_bot/yourstory`                   | Port to Gemini chat                                  |
| Subtitles, vote card, music mix                                                                 | SA `apps/your-story-reels`                  | Port                                                 |
| Moving stills (Ken Burns)                                                                       | SA `apps/your-story-reels`                  | Port                                                 |
| Persian voice, pause trimming, voice list                                                       | SA `packages/core/speech`                   | Port from Vertex AI to a user's key, fewer requests  |
| Posting times, retries, reports                                                                 | SA `packages/social/publish`                | Port                                                 |
| Comments, likes, drafts, blacklist, votes                                                       | SA `packages/social/engage`                 | Port                                                 |
| Captions, story suggestions, Telegram reviews                                                   | SA `captions`, `studio_bot`                 | Port                                                 |
| Story hunt, week-ahead ideas, callout comment, Telegram channels, more languages, transcription | SA `studio_bot`, `packages/social`, `story` | After v1                                             |
| Blender cartoons, minis, the Ink visual novel                                                   | SA, YS                                      | Other products, not planned                          |

## Risks

- **Google accounts.** [Google's Terms](https://policies.google.com/terms?hl=en-US) restrict automated access that violates the machine-readable instructions on its pages, and bypassing protective measures. This needs a careful reading before release. Users also report Flow lockouts for ["unusual activity"](https://discuss.ai.google.dev/t/flow-we-detected-unusual-activity/171191). The app runs one job at a time with low limits, stops completely on any warning, and does nothing to avoid detection. The setup screen states the risk.
- **Limits.** Gemini limits [refresh every 5 hours up to a weekly limit](https://support.google.com/gemini/answer/16275805?hl=en), Flow has its own limits, and free speech has a daily one. The queue pauses and resumes around all three.
- **Availability.** Flow works only in [listed countries](https://support.google.com/flow/answer/16353544?hl=en). Iran is not on the list.
- **Page changes.** Selectors live in one file per site, with a check that reports what broke.
- **Publishing.** Today it needs self-hosted Postiz, Docker and cloud storage. Direct upload must be tested. It is also undecided whether users create their own Meta and Google developer apps.

## Where we are

Written on 2026-12-24. Start here when you continue the work, and keep this section current.

The owner tried the work up to the script step on 2026-12-24 and said it works. Which parts ran on the real pages was not noted.

**Works in the app:** projects, stories, characters with their sheets, the script of a story, the voice form with a sample, pairing, the MCP server, and the Pictures card. The Windows installer works too. `packages/render` makes a finished video, but the app does not use it yet.

**Stories and Flow projects:** the app saves the Flow project of each story. The first picture of a story makes the project, and later pictures go back to it. When Flow says "Project not found", the extension makes a new project and the story moves to it. Flow probably says the same when Chrome uses another Google account. When Flow does not open, the story keeps its project. A picture without a story goes to a separate project for tests. The Pictures card has a Story choice for this. A project that still has stories cannot be deleted. This was tested with a copy of the Flow page. On the real one only the "Project not found" page was seen, with an address that never existed.

**Characters:** each one belongs to a story and has a name, looks and one outfit. The user has Flow draw the identity sheet, looks at it and approves it. Only then can the outfit sheet be drawn from it. A new identity sheet removes the outfit sheet, and new looks or a new outfit withdraw the approval of the sheets that show them. An agent can write and change characters, but making and approving sheets has no command. Picking a voice comes with the voice step. The prompts are the ones tried by hand on 2026-12-23. From the app they were tested only with a copy of the Flow page.

**Limits of characters:** adults only, because the prompts ask for an adult actor, and one outfit for each character.

**Script:** the page of a story asks what happens and in which language. Gemini writes a hook, places, scenes, shots, spoken lines and the vote, and the user approves the version they read or asks for changes. Every new version replaces the old one, gets new ids and needs approval again. The app sends the whole story each time and saves the chat only to go back to it, so a deleted chat is replaced by a new one. A script that cannot be used is explained and the old one stays. An agent can read and write a script, but asking Gemini and approving have no command. A character in the script cannot be deleted. Shot count and speakers per scene are asked for, not enforced.

**Left out of the script step:** a free chat with Gemini in the app, prepared tasks such as suggesting a story, changing one line by hand, and SA's set bible, blocking and props. The last ones belong to the picture step.

**Tested on the real Gemini page, 2026-12-24, by hand:** the parts the extension looks for, a short message and its answer, a chat that does not exist, the signed-out page, and long messages in the prompt box. Its editor joins the lines of typed text and drops lines of one character, so the extension pastes the message and compares it line by line. The box takes about 32,000 characters and cuts off the rest silently. The extension itself ran only on a copy of the page.

**Tested on the real Flow page, 2026-12-24:** pictures without references at 1K (756x1344), and one with two references at 2K (1530x2720). The person came from the first reference and the place from the second. The user pressed the button for the one with references.

**Not known yet:** a character sheet made from the app, two stories in two Flow projects, a failed picture, its Retry button and Flow's warnings on the real page. Also a whole script from the real Gemini page, how good it is, how Gemini words its limits, and whether it finishes while its tab is in the background.

**Known problems:**

- After the extension is reloaded it forgets its tab, so the old tab stays open next to the new one. The group is found again.
- The extension takes its own press of Generate as done without checking that Flow got it. Seen twice on the copy of the page, only with several test apps running at once: the app said "Flow is making the picture" and nothing was made. After three minutes it asks the user to look.

**Next, in this order:**

1. Places and shots as a queue of pictures that survives a restart. A new version of a script gives every place and shot a new id, so this step has to decide which pictures are kept.
2. Voice and video for a whole story, from the packages that exist.

Approvals stay out of the commands, so an agent cannot approve its own work.

## Order of work

1. **Shell** (done): monorepo, desktop window, theme and navigation.
2. **Tests:** Persian speech in one request (done, on Vertex AI), cutting it into lines (done for one five-line scene, a longer one is next), and a long structured Gemini chat (built, not yet tried on the real page).
3. **Foundation:** core, database, extension pairing, and the MCP server with the project commands (done).
4. **Create:** project, characters, script, pictures, approvals.
5. **Finish:** voice, video, publishing, votes, next episode.
6. **Reach:** Telegram, comments, and the rest of the MCP tools.
7. **After v1:** the items marked so above.

Every new command is also an MCP tool. Not in v1: cloud hosting, team accounts, a mobile app and TikTok.

## Open decisions

1. Which voice service should the setup guide recommend first?
2. Which license? MIT is the suggestion, matching ts-clean-starter.
3. Is "soft key" right as raised, softly shaded keys that press in? The shell uses that reading.
4. How does the app get ffmpeg? `packages/render` uses the one on the PATH. Shipping it is easier for users, but builds with x264 are under the GPL.
