# StoryPilot design

Date: 2026-12-23. Status: draft, with the decisions below made.

**Changed on 2026-12-30:** the Chrome extension and the Local API are no longer part of StoryPilot. Gemini and
Flow are used through the separate program tabgate, see [StoryPilot and tabgate](../tabgate.md). Where this
document says that the extension works for the app, tabgate's extension does.

StoryPilot is an open-source desktop app that runs story channels on Instagram and YouTube, from the first idea to answering comments. A Chrome extension works in the user's own Gemini and Google Flow tabs, so text and pictures need no API key. The user can instead add services, such as an API key or a command line program, and choose one for chat, pictures and voice.

## Decisions

Made by the owner:

- The name is StoryPilot.
- It is a new TypeScript monorepo that follows [ts-clean-starter](https://github.com/Aryan-mor/ts-clean-starter). All docs are in English.
- It is an Electron app with its own title bar and a "soft key" look. The UI starts from [shadcn-admin](https://github.com/satnaing/shadcn-admin).
- **Episodes are made of pictures with a voice.** Flow draws the pictures and the app turns them into a video. Flow video was tried and dropped because of its cost.
- **The user chooses who does what.** Services are saved once, with their key, and each of chat, pictures and voice has one choice (2026-12-25, see [services and plugins](2026-12-25-services-and-plugins.md)). The owner's own test version speaks with Google Vertex AI.
- Unless the user chooses another, Gemini is the chat and Flow draws the pictures. Each story has its own Gemini chat and its own Flow project.
- **Flow is used directly, not through its agent.** The extension fills in the prompt, model, shape and reference pictures itself.
- **Pictures are photorealistic, and characters are made the way `your-story-v2` makes them.** See [Pictures](#pictures).
- **Characters and places belong to the whole app**, and a story is a series of episodes (2026-12-25, built, except what [the order](#order) still lists). See [Library and episodes](#library-and-episodes).
- Approvals happen in the app, or in Telegram if the user adds a bot.
- Everything is available through MCP, so a user's agent can run the whole process.

Everything marked **Proposal** below is a suggestion that can still change.

## What the user can do

- **Projects** hold many stories, choose their characters and places from the library, and are linked to one or more accounts.
- **Accounts** are Instagram and YouTube channels, each managed on its own. An `agent.md` guide teaches an AI agent to open the browser, get the platform's API keys and tokens, and connect them.
- **Stories** start in the Gemini chat, which the user can start and continue from the app. Prepared tasks, such as suggesting a new story, are ready to pick.
- **Schedule** sets the posting times.
- **Comments** are answered by prompts that say who gets an answer and in what voice. They go to Gemini in groups.
- **Telegram** receives new stories and can list and control projects.

## Library and episodes

Decided on 2026-12-25. **All four steps of the [order](#order) are built.** The owner chose the shared library, looks for each character, and episodes under a story.

```
Library (whole app)
├── Character: name, description, identity sheet, voice
│   └── Look: outfit and condition, one sheet
└── Place: name, description, one picture
    └── Changed place: a place of its own, drawn from the one before

Project: the characters and places it uses
└── Story: a series, with its Gemini chat and Flow project
    └── Episode: idea, language, script, ending, and optional lines in the other language
        └── Scene: one place, time and light
            └── Shot: its people, each in one look
```

There is no level for sequences, because a scene already is one place at one time.

**Proposal:** each character, place and story belongs to a world, such as Real or Anime, which says how everything in it is drawn. See [Worlds](2026-12-28-worlds.md). Real, Anime and Semi-realistic Webtoon are built, and users can add their own.

### Looks

- **They are flat lists.** "Coat, arm in a cast" is one look, not a coat with a condition below it. Every look is drawn from the identity sheet, so a face does not drift from look to look. A character without looks wears the basic outfit of its kind (such as woman, man or demon) on that sheet, sent to Flow as an outfit picture, in place of any clothes its description names. A character without a kind wears the clothes of its description, or else a white T-shirt and jeans.
- **Each one is general or belongs to one story.** A broken arm stays out of the other stories. A look that a script adds starts in its story, and the user can let all stories use it (built, table `story_looks`).
- **Looks that change the face** (a scar, another haircut) need new prompts, because the ones now forbid it. The script rules tell Gemini not to add them.
- **A voice belongs to the character**, not to a look.

### Places

A place works like a character, with these differences (built):

- **The script usually brings it.** When the user approves the script, a new place enters the library and is chosen in the project and the episode. The user can also add one by hand.
- **A lasting change makes a new place**, such as "parking lot after the crash", with `changedFrom`. It is drawn from the picture of the place before. The library has no separate level for states, because a changed place has its own words, picture and approval like any other.
- **A changed place that a script adds is chosen only in its episode**, and the next episodes take it over. So a crash does not reach the other stories of the project, until the user chooses the place there. Deleting a story leaves its places in the library.
- **Every name is used once.** When a script adds a second "kitchen", it becomes "kitchen 2".
- **Time of day, light and weather belong to the scene.** A night in the café is not a new place.
- **Each room is a place.** A kitchen and a living room are two places, because each needs its own picture.
- **A place is seen from one side.** Its one picture does not show what is behind the camera, and the script rules keep the camera on that side. More sides would need more pictures for a place, which is left for later.
- **Things that move between places**, such as a car, are not part of a place. They would be a third kind in the library, also for later.

### Rules

1. **An episode keeps the pictures it used.** It saves which picture of a look or place it used when the first shot is drawn from it. When the library gets a new picture, the episode offers it and changes only when the user says so. Without this rule, a new sheet for episode 5 would drop the shots of episode 1. A new identity sheet, or a new picture of the place before, marks what was drawn from it as outdated and deletes nothing.
2. **Gemini sees only what was chosen.** A new episode starts with the characters and places of the one before, and the user can add others that the project uses. This keeps the message short, which is already near its limit for long scripts.
3. **Gemini picks by short keys**, as it does for characters now. It can also propose a new place or look, but no new character.
4. **Proposals enter the library when the user approves the script**, so a version that was not approved leaves nothing behind. Their pictures need approval as before.
5. **The next episode starts where the last one ended.** The request says what happened in the episode before, where it ended, its last three shots, how it closed, and the last look of each person. A question ending also names its vote. A place that changed is marked, so the story does not go back to the one before the change. Only the episode directly before counts, and only with an approved script.
6. **What an episode uses can be archived, not deleted.** Deleting a story removes only its own looks. Until archive is built, what a script uses simply cannot be deleted.
7. **The same face in another role** is a copy of the character, made with "Duplicate".
8. **Library pictures get their own Flow project**, because a character can exist before any story. The extension already uploads a missing reference to the project of the story.

### Moving what exists

- The script and idea of each story become its first episode (built).
- Its characters move to the library and are chosen in its project and episodes. The outfit became the first look, and since 2026-12-27 that look is the character's own sheet (migration `no_main_look`). Characters with the same name are not merged. An episode with pictures keeps the approved sheets of its people (built).
- Places of an approved script move to the library with their pictures and approvals. The others stay in their script until it is approved (built).
- Place pictures were saved under a hash of their words, which SQLite cannot compute. So code moves them when the app starts, not a migration (built, `adopt-places.ts`).

### Order

Each step ends with a working app.

1. **Episodes** (built on 2026-12-25): the script, idea and pictures moved from the story to an episode. The story page lists its episodes, and each has the tabs of before. A new episode starts in the language of the last one. Deleting one leaves the numbers of the others.
2. **Characters** (built on 2026-12-25): the library page, looks, the choice in each project, and rules 1, 2 and 8 for characters. A character that the script of an episode uses cannot be taken out of that episode or deleted. Missing until later:
   - Gemini reads the outfit from the library, also when the episode still uses an older sheet. After a changed outfit, a new script can name clothes that the pictures do not show, until the user takes the new sheet.
   - Archive and "Duplicate" (rules 6 and 7) are not built.
3. **Places** (built on 2026-12-25): the library page, changed places, the choice in projects and episodes, and rules 1 to 4 and 8 for places. Gemini picks from the chosen places and proposes new ones, otherwise every script would add the same places again. Limits:
   - The words of a place in the library are changed on the Places page, not with "Ask for changes", because other episodes use it too.
   - A place that is in a script, or that another place changed from, cannot be deleted. Archive is not built.
   - A new description reaches the next script at once, also when the episode still uses the older picture.
   - Not tried on the real pages: whether Gemini uses the keys and adds no similar place.
4. **Looks and endings in the script** (built on 2026-12-25): Gemini picks a look for each person in each shot, proposes new ones, and gets the end of the episode before. A new look enters the library when the user approves the script, and its shots wait until its sheet is approved. New places also reach the later episodes that have no script yet. Limits:
   - The app does not know which option won the vote, so the idea of the next episode has to say it.
   - Gemini hears only about the episode directly before, not the older ones. Their looks and places are still in its lists.
   - "Ask for changes" does not repeat the end of the episode before, because a long script nearly fills the message. The owner's script of 18 shots with a note of 2,000 characters takes about 28,700 of 31,000.
   - Not tried on the real pages: whether Gemini adds looks only when something changes.

## How an episode is made

The steps (**proposal**):

1. **Characters.** Flow draws an identity sheet for each one, and an outfit sheet from it for each look. The user approves them and picks a voice.
2. **Script.** Gemini splits the story into scenes, shots and spoken lines. The user approves.
3. **Pictures.** Flow draws each place empty, then one picture per shot from the character sheets and the place. Gemini checks that faces, clothes and places match, and the user approves.
4. **Voice.** The app sends the lines to the voice service the user chose. The user can listen and redo a part.
5. **Video.** The app moves slowly over each picture for as long as its lines last. It adds subtitles, music and the end card, all with ffmpeg on the user's computer. A question ending uses the vote card.
6. **Publish.** The user approves the caption and time.
7. **Next episode.** The app counts the votes in the comments, and the winning option continues the story.

### Pictures

Making one picture is built: the extension and the Pictures card on the Connections page. All four steps below are in the app, on the page of each story. They come from YS (`packages/images`, style `cinematic-realistic`) and were done by hand in Flow on 2026-12-23.

| Step                        | Shape | Reference pictures, in this order                              |
| --------------------------- | ----- | -------------------------------------------------------------- |
| 1. Identity sheet           | 16:9  | The outfit picture of the kind                                 |
| 2. Outfit sheet (of a look) | 16:9  | The identity sheet, then the reference picture if there is one |
| 3. Place                    | 9:16  | None, or the place before it changed                           |
| 4. Shot                     | 9:16  | Sheet of each person, then place                               |

- **A sheet** shows one person on a gray studio background: four full-body views, a large portrait and two smaller ones. The identity sheet shows the basic outfit of the picture for the character's world and kind (without a kind, the clothes of the description, or else a white T-shirt and jeans), and shots are drawn from it. An outfit sheet replaces those clothes and keeps the face.
- **The result.** Two people kept their face, clothes and place across four shots, judged by eye.
- **Cost.** Flow showed 0 credits for Nano Banana 3 at 2K on an AI Pro account.
- **Failures are common.** Five of ten pictures failed at first, without a charge, and all worked on a retry. The extension gives up after three failures.
- **Who presses the button.** Flow ignores clicks from scripts on its button. Since commit `b0ccf93` the extension presses it through `chrome.debugger`, as YS did, and the user presses it only when that fails. This gets around a protection of Google and can put the account at risk, see [Risks](#risks). The first version left every press to the user. A paid API key would be the official automatic way.
- **A reference needs a file name with an extension.** Flow ignores a pasted file without one and says nothing.
- **A reference is uploaded once per project.** Its file name is made from its content
  (`tabgate-<hash>.jpg`). Before pasting, the extension searches that name in the list behind "Add
  ingredients" and uses "Add to prompt". When the name is not there, or the list does not work as
  expected, it pastes the file as before. Finding and adding was tried on the real page on 2026-12-24
  with older file names; no upload or picture was made there.
- **An uploaded reference gets its own tile**, which can come after the tile of the new picture and
  cover its place as the newest. The extension skips tiles that show a reference. Found on the copy
  of the page.
- **The shape can change by itself** when a reference is added, so the extension sets and checks it last.
- **Say how close the camera is.** "From the waist up" alone gave a distant full-body picture. Naming the distance brought it closer.

**The pictures of an episode.** The places come first, then the shots in the order of the script, one at a time. A shot waits until the script, the sheet of everyone in it and the picture of its place are approved. The queue pauses at the first failure. It never starts a picture again by itself, also not after a restart, and a warning from Flow keeps it paused until the user looked. What is left to draw is read from the saved story, so nothing is lost when the app closes. A saved warning also stops character sheets and test pictures. It holds back Flow only: other services keep drawing.

**A place that changed.** On the first real story the cars moved and lost their damage from shot to
shot, because only words described them. Every shot was drawn from the empty place, which kept the
building the same in all of them. So when something changes a place for good, the script adds a new
place with `changedFrom`, and its picture is drawn from the picture of the place before. The shots
there use it as their reference. Things that stand in a place from the start belong in its first
picture. Not tried on the real Flow page yet. Things that move between places would need their own
reference sheets, which are not built.

**Make again** asks what should be different. The text goes at the end of the prompt for that one
drawing. It is not saved and does not change which script part the picture belongs to.

**The page of an episode** has the tabs Characters, Script, Places, Shots and Voice, and opens at the first step
that needs the user. What Chrome does or why it stopped is shown above the tabs.

**Which pictures a new script keeps (proposal, built).** A picture is saved under what it was drawn from, not under an id of the script: the picture and time of a shot, with its reference pictures. A shot that did not change keeps its picture and approval. Two shots with the same words and references share one picture. The picture of a place belongs to the library. When a place or an outfit sheet gets a new picture, the episode keeps its shots until the user takes the new one. Then the shots drawn from the old one are gone, and the app has no way back to them.

YS also attaches a cropped close-up of each main character's face. That was not needed here and is not tested.

### Voice

Built: `packages/voice`, the voice choice and the sample on the Connections page, a voice for each character, and the Voice tab of an episode. It uses the [AI SDK](https://ai-sdk.dev), so a new service is a small addition.

| Service          | Whole scene in one request | Tested                                 |
| ---------------- | -------------------------- | -------------------------------------- |
| Google Vertex AI | Yes, up to two speakers    | Yes, with real Persian speech          |
| Google AI Studio | Yes, up to two speakers    | Request only, no real key yet          |
| OpenRouter       | No, one request per line   | Request only, no real key yet          |
| OpenAI           | No, one request per line   | No, it shares its code with OpenRouter |
| Other            | No, one request per line   | With a local stand-in for a service    |

"Other" is any service with an OpenAI-style speech address, including one on the user's computer. OpenRouter also [offers ElevenLabs and more](https://openrouter.ai/docs/guides/overview/multimodal/tts).

**Persian test, 2026-12-23.** Five lines for two speakers went to `gemini-3.8-flash-tts` on Vertex AI in one request and came back as 16.8 seconds. A local speech-to-text model read back every word correctly. How natural it sounds needs a person's ear.

**The recordings of an episode (built on 2026-12-26).** Each scene is one part, or several when more than two people speak in it, because one request speaks at most two. The parts are the same for every service. "Record all" records what is missing, one part after another, and saves each one at once. It stops at the first failure and never asks again by itself. The user listens to each part, can record it again, and approves it. A part needs an approved script and a voice for each character in it. The narrator has the voice chosen under Connections. An agent can choose voices, read the parts, have them recorded and approve them. Tried in the running app with a local stand-in for a service. [A real one](#video) was tried with scripts on a copy of the data, not in the app.

- **What is kept.** A recording is saved under its words, styles, language and voices, so a part that a new script did not change keeps its recording and approval. The recordings of an old voice come back when it is chosen again.
- **What is not noticed.** Another service, model or narrator voice under Connections does not change what is recorded already. Record those parts again by hand.
- **One request for each line**, also with Gemini speech, because the lines of one long recording often cannot be told apart, see [the real voice test](#video). "Record in one go" in the menu of a part still asks Gemini for all its lines at once.
- **A failure or Stop keeps the lines that arrived.** Continue, or "Record all", asks only for the missing ones.
- **One speaker with several lines** goes to Gemini as one request with a single voice, because Google's pages disagree on whether the setting for two speakers takes one. This was checked against the documentation and the AI SDK, not with a real key.
- **Voice names belong to the service.** After a change of service, a name it does not know fails with the message of that service.
- **The end card** is recorded as its own part. A question ending uses the vote card: every option is a numbered comment. To be continued and the end of the story speak only the title.
- **A second language** keeps the same pictures. Its lines, approval, voices, recordings, video and publish text are saved apart. Extra-language recording waits until a narrator voice and each speaking character's voice of that language are chosen.

**Keys.** A key is encrypted with the operating system's key storage and never sent back to the UI. A saved key goes only to the service and address it was saved for. Plain http is allowed only on the same computer.

#### Google AI Studio limits

Limits were read in AI Studio on 2026-12-23, prices on [Google's price page](https://aistudio.google.com/docs/pricing).

|                      | Free                                  | Paid                                                           |
| -------------------- | ------------------------------------- | -------------------------------------------------------------- |
| Requests             | 3 a minute, 10 a day for each model   | Far higher                                                     |
| Price                | None                                  | $9 per million audio tokens, $18 from 2027-01-01               |
| One minute of speech | None                                  | About $0.014, then $0.027, at 25 tokens a second (an estimate) |
| Use of the content   | Google may use it, people may read it | Not used to improve products                                   |

- **Ten requests a day is the main limit.** Each line is one request, so the test episode with its 27 lines would take three days, and "Record all" also stops after three lines in a minute until the user presses it again. "Record in one go" needs one request for a part. Every finished line is kept, so only missing lines and changed parts are sent.
- **The key is free only in a project without billing.** Limits belong to the project, not the key. The service form says so. Still to build: showing how many requests were sent today.
- **The free key is for speech only.** It allows no Nano Banana pictures, so pictures stay in Flow.
- **Europe needs a check before release.** [Google's terms](https://aistudio.google.com/docs/terms) allow only paid use when an app is made available to users in the EEA, Switzerland or the UK. Whether that covers an open-source app where users bring their own key is unclear. In those places, the paid rules on data also apply to free use.

### Video

Built on 2026-12-26, as [the video step](2026-12-26-video.md) describes. `packages/render` turns pictures, speech and a vote card into a 1080x1920 video at 30 frames a second, and the Video tab of an episode makes it with the ffmpeg on the user's computer.

- **Finding the lines.** One recording holds a whole scene, and its longest pause can be inside a line. The script is known, so each line must end at the pause nearest to its share of the letters. When two pauses fit about as well, or none is near, the package does not guess and reports it, and the part has to be recorded again. This often fails, see the real voice test below, so it matters only for a part that was recorded in one go.
- **Pauses.** Silence around a line is cut, and pauses inside it are at most 0.35 seconds.
- **Pictures.** A picture stays for all its lines and moves without a jump between them. The camera moves in parts of a pixel, and every frame has the same quality, because the first real video stuttered and flashed.
- **Subtitles.** Up to four words at a time. Each sentence starts when it is spoken.
- **Vote card.** The question with two or three options, read aloud, over the last picture blurred.
- **Sound.** Each voice line, including the end-card narration, is brought to about -16 LUFS with constant gain before mixing. Lines whose style is whisper, hushed, quiet or soft stay about 2 LU quieter, at about -18 LUFS. True peaks of each line stay at or below -1 dBTP. The finished mix is then about -14 LUFS, the level SA uses for Instagram and YouTube. Music is optional, and the repo has none, because the license of SA's themes was not checked.
- **Speed.** The 25-second sample took between 21 and 42 seconds on the owner's computer.

The vote card is one more part to record, and every option is a numbered comment. Each recorded line is saved as it arrives, and a recording whose lines cannot be told apart has to be made again. The cover picture moved to publishing.

Tried with stand-in services, also in a packaged app. **Not tried:** the installer itself on a computer.

**Real voice test, 2026-12-26.** One English episode with real pictures, on Vertex AI with `gemini-3.8-flash-tts`. Recorded as whole scenes, the lines could be told apart in 1 of 3 scenes, and in none of 5 groups of four lines. The length of the pauses cannot decide it, because most of these recordings had no clear gap between lines and pauses. The two scenes that failed were then recorded line by line, with 22 requests, and the episode gave a video of 117 seconds.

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

| Path                               | Job                                 | State   |
| ---------------------------------- | ----------------------------------- | ------- |
| `apps/desktop`                     | Electron shell and UI               | Started |
| `packages/ui`                      | Components and theme                | Started |
| `vendor/tabgate/apps/extension`    | Tab group, Gemini and Flow          | Started |
| `vendor/tabgate/packages/protocol` | Messages between core and extension | Started |
| `packages/core`, `packages/db`     | Projects, stories, approvals, jobs  | Started |
| `packages/voice`                   | Speech through the chosen service   | Started |
| `packages/services`                | Saved services, pictures and chat   | Started |
| `packages/render`                  | Moving pictures, subtitles, cards   | Started |
| `packages/social`                  | Publishing and comments             | Started |
| `packages/mcp`                     | Lets the user's agent run commands  | Started |
| `packages/telegram`                | Adapter of the core                 | Planned |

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

Built: pairing, the connection, the tab group, making one picture in Flow and sending one message to Gemini.

- It creates a tab group and acts only on Gemini and Flow tabs inside it, with a visible "in control" state and a stop button.
- **Pairing.** The app shows a six-digit code that works once, for five minutes and five wrong tries. The user types it in the extension, and both sides save a secret. The app encrypts it. Chrome's storage does not, but web pages cannot read it.
- **Every connection starts with a proof from both sides**, made from the secret without sending it. The app goes first, so a program that takes the port while StoryPilot is closed gets nothing.
- **Only this computer and only the paired extension can connect.** The app checks the address of the extension, so websites are refused.
- **One browser at a time.** Pairing another one disconnects the first.
- **The port is fixed at 47650.** If another program uses it, the Chrome page says so.
- **One picture.** The worker opens the story's Flow project, or StoryPilot's own one for tests, in a new tab of the group and passes the order to `flow-page.js` inside that page. A banner there shows the step and a Stop button. The result returns in parts that fit the 64 KiB message limit and is saved in the app's `pictures` folder.
- **One message.** The worker opens the story's Gemini chat, or a new one, and `gemini-page.js` writes the message, presses Send and waits for the code block of the answer. Each message starts with a short id, so an older answer is never taken for the new one. The message is sent once and never again by itself.
- **One job at a time.** A picture and a message to Gemini do not run together. A queue of pictures runs in the app, and the extension gets one order after another.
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
- **The open page loads again** after an agent changes something.

### Approvals and accounts

- Each project sets every step to "ask me" or "automatic". Everything starts as "ask me", which needs the user's approval: in the app, in Telegram, or through their agent with MCP.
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

**Next:** a real test post. Publishing through Postiz was built on 2026-12-26 and tried only against a stand-in Postiz, see [Publishing](2026-12-26-publishing.md). Since 2026-12-26 an episode is recorded line by line from the start. The video step was built on 2026-12-26 and tried with a real voice service the same day, see [Video](#video). The voice step was built on 2026-12-26, see [Voice](#voice). [Library and episodes](#order) was built on 2026-12-25 and is in `main`. It ran with copies of the Flow and Gemini pages, not on the real ones. Moving the data was tried on a copy of the owner's database, and nothing was lost.

The owner tried the work up to the script step on 2026-12-24 and said it works. Which parts ran on the real pages was not noted.

**Works in the app:** projects, stories with episodes, a library of characters with their looks and sheets, a library of places with their pictures, the script of an episode, the pictures of its places and shots, the services and installed [plugins](../plugins.md) with the choice for each work (only Vertex AI for voice was tried with a real key), the recordings of an episode and a voice sample, pairing, the MCP server, the [local API](2026-12-28-local-api.md) for other programs (built on 2026-12-28; on 2026-12-29 an answer, a follow-up and a picture worked on the real Gemini and Flow), and the Pictures card. The Windows installer works too. The Video tab of an episode makes the finished video.

**Stories and Flow projects:** the app saves the Flow project of each story. The first picture of a story makes the project, and later pictures go back to it. When Flow says "Project not found", the extension makes a new project and the story moves to it. Flow probably says the same when Chrome uses another Google account. When Flow does not open, the story keeps its project. A picture without a story goes to a separate project for tests. The Pictures card has a Story choice for this. A project that still has stories cannot be deleted. This was tested with a copy of the Flow page. On the real one only the "Project not found" page was seen, with an address that never existed.

**Worlds (2026-12-28, step 3 of [Worlds](2026-12-28-worlds.md)):** Real, Anime and Semi-realistic Webtoon. A character, place or story belongs to one, which decides the kinds, the outfit pictures and the words of every picture. The two drawn worlds were tried by hand in Flow and in the app against the fake Flow page, not yet from the app on the real one. Users add their own worlds and kinds on the Worlds page (step 4), tried only against the fake page.

**Characters:** they are in one library for the whole app. A project chooses from the library, and an episode chooses from its project. Each one has a name, a description and any number of looks. The user has Flow draw the identity sheet, looks at it and approves it. Only then can the outfit sheet of a look be drawn from it. A new identity sheet keeps the outfit sheets, but they have to be made again before they can be approved. A new description or outfit withdraws the approval of the sheets that show it. An episode keeps the sheet of its first shot and offers a newer one, which the user accepts (in the app, or through their agent), because the shots with that character are then drawn again. An agent can write and change characters, and have sheets made and approve them. Each one has a voice, which the user names and can hear first. The prompts are the ones tried by hand on 2026-12-23. From the app they were tested only with a copy of the Flow page. Since 2026-12-29 an outfit can be 4000 characters and a look can have a reference picture of the user's own, which goes to Flow after the identity sheet for the clothes and condition, never the face. A picture prompt can then be 10,000 characters; how much the real Flow takes is not measured.

**Places:** they are in the library too, with one picture each. The Places page adds, changes, draws and approves them. A project and an episode choose from them like characters, also before there is a script. A new description or picture withdraws the approval of the place and of those that changed from it. A changed place has to be drawn again before it can be approved. The Places tab shows the newest picture of the library, while the shots keep the one they were drawn from, and a notice offers the newer one. An agent can write and choose places, have them drawn and approve them.

**Limits of characters:** adults only, because the prompts ask for an adult actor, and a look cannot change the face or hair.

**Script:** the page of an episode asks what happens, in which language, and how it ends: a question, to be continued, or the end of the story. Gemini writes a hook, places, looks, scenes, shots and spoken lines, and a vote when the ending is a question. The user approves the version they read or asks for changes. Changing only the ending keeps the saved script and withdraws approval. Every new version replaces the old one, gets new ids and needs approval again. The app sends the whole story each time and saves the chat only to go back to it, so a deleted chat is replaced by a new one. A script that cannot be used is explained and the old one stays. An agent can read and write a script, ask Gemini and approve it. A character or a look in the script cannot be deleted. Shot count and speakers per scene are asked for, not enforced.

**The check of a script (2026-12-24).** The pictures of the first real story showed problems that
were in the text already. So the first request now carries checks as a writer, a director and a camera
operator, and after the answer the app sends one more message in the same chat that asks Gemini to
apply them to what it wrote, also after a change request. The first version is saved at once and the
checked one replaces it, so a failed or stopped check loses nothing. The check does not repeat the
script, which would not fit for a long story, and its answer is not used when Gemini had to open a new
chat. Every request now costs two messages. Not tried with the real Gemini yet. A change request
still repeats the whole script: for the 18 shots of the first story it is about 27,400 of 31,000
characters with a note of 2,000. A script of the full 28 shots probably cannot be changed in one
message, which is not solved.

While Gemini works, its box stays in view at the top of the story page and the script buttons are off. The
buttons that approve a whole step stay at the bottom of the window.

**Left out of the script step:** a free chat with Gemini in the app, prepared tasks such as suggesting a story, changing one line by hand, and SA's set bible, blocking and props. The last ones belong to the picture step.

**Tabs, accounts and section buttons (2026-12-24, after the owner's first try of the queue).**
StoryPilot keeps one tab per site and uses it again; after a failed or stopped job the tab is loaded
again first. A job that got stuck before anything was sent (before Flow's button or Gemini's Send) is
loaded again and tried once more. A warning, a price in credits, Stop and sign-in are never tried
again. A list of allowed Google accounts can be saved on the Chrome page; empty means the open one.
StoryPilot reads the address from Google's account button, whose label was seen on the real Flow page
(not yet on Gemini), and switches with `?authuser=`, which is a guess tested only on fake pages. With a
list set the job stops when the address cannot be read.
Places and Shots each have "Make all in Flow" and "Approve all".

**Pictures of places and shots:** built as described under [Pictures](#pictures). An agent can read them with `storyboard_get`, have them drawn and approve them. The owner drew pictures on the real page on 2026-12-24; which problems they met was not all noted. A shot with several people was never drawn there. Gemini does not check the faces, clothes and places yet, so the user judges them.

**Tested on the real Gemini page, 2026-12-24, by hand:** the parts the extension looks for, a short message and its answer, a chat that does not exist, the signed-out page, and long messages in the prompt box. Its editor joins the lines of typed text and drops lines of one character, so the extension pastes the message and compares it line by line. The box takes about 32,000 characters and cuts off the rest silently. The extension itself ran only on a copy of the page.

**Tested on the real Flow page, 2026-12-24:** pictures without references at 1K (756x1344), and one with two references at 2K (1530x2720). The person came from the first reference and the place from the second. The user pressed the button for the one with references.

**Not known yet:** a character sheet made from the app, two stories in two Flow projects, a failed picture, its Retry button and Flow's warnings on the real page. Also a whole script from the real Gemini page, how good it is, how Gemini words its limits, and whether it finishes while its tab is in the background.

**Known problems:**

- A warning from Flow during a character sheet or a test picture is forgotten when the app closes. Only a warning during the queue is saved.
- Flow's button sometimes stayed unpressed although the debugger reported success (seen on the copy of
  the page; Chrome's debugging bar changes the height of the window, which likely moves the button). Now
  only a click that the page saw counts: after a miss the button is pressed once more, and then the
  user is asked to press it.

## Order of work

1. **Shell** (done): monorepo, desktop window, theme and navigation.
2. **Tests:** Persian speech in one request (done, on Vertex AI), cutting it into lines (works for some scenes only, see [Video](#video)), and a long structured Gemini chat (built, not yet tried on the real page).
3. **Foundation:** core, database, extension pairing, and the MCP server with the project commands (done).
4. **Create:** project, characters, script, pictures, approvals. Then the shared library and episodes, in [this order](#order).
5. **Finish:** voice (done), video (built), publishing, votes, next episode.
6. **Reach:** Telegram, comments, and the rest of the MCP tools.
7. **After v1:** the items marked so above.

Every new command is also an MCP tool. Not in v1: cloud hosting, team accounts, a mobile app and TikTok.

## Open decisions

1. Which voice service should the setup guide recommend first?
2. Which license? MIT is the suggestion, matching ts-clean-starter.
3. Is "soft key" right as raised, softly shaded keys that press in? The shell uses that reading.
4. How does the app get ffmpeg? `packages/render` uses the one on the PATH. Shipping it is easier for users, but builds with x264 are under the GPL.
