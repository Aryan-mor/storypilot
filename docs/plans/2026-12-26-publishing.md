# The publishing step

Date: 2026-12-26. Status: approved on 2026-12-26. Build steps 2 to 5 are done against a stand-in Postiz. Step 1 (a real post) and step 6 are open. Part of the [StoryPilot design](2026-12-23-storypilot-design.md).

## Why

An episode ends as a video file on the computer. The owner then has to upload it, write its text and be there at the right time, once for each platform. This step takes a finished episode to Instagram and YouTube from inside StoryPilot, on a schedule.

It has two stages. **Stage 1** posts through [Postiz](https://postiz.com), an open-source scheduler that the user connects. **Stage 2** posts directly, for people without Postiz. This document designs stage 1. Stage 2 gets its own design, and [what is known for it](#stage-2-posting-directly) is kept at the end.

**Done means:** on the page of an episode the user reads the text, picks a time for each channel and presses "Schedule". The video goes out on Instagram and YouTube at those times, and StoryPilot shows the links.

**It fails if:** a video is posted twice, something goes out that the user did not approve, or StoryPilot says "scheduled" when Postiz does not have the post.

**Not in this step:** counting votes, comments, Stories, Telegram, TikTok, posting without Postiz, and a designed cover picture.

## Decided by the owner

- Anyone who downloads StoryPilot can connect their own channels.
- Posts are scheduled, and scheduling is the work of Postiz. StoryPilot has no scheduler of its own.
- StoryPilot creates the posts in Postiz, and a post can be opened in Postiz from StoryPilot.
- Without Postiz, a user can only post right away (stage 2).
- Postiz first, direct posting second.
- The flow: the chosen chat service writes the text, the user edits and approves it, and nothing goes out without that. A post that is not out yet can be changed or cancelled. After an unclear failure, StoryPilot checks before it sends anything again. Posts carry the "made with AI" label.

The owner also chose that a missed Instagram time is posted late, and asked about when it is very late. That was meant for a scheduler inside StoryPilot. With Postiz, what happens after a missed time is up to Postiz, see [Known limits](#known-limits).

## My calls

Each can still change.

- **Posting times are kept in Postiz**, as the "time slots" of a channel. Postiz tells which one is free next, and StoryPilot suggests it. So there is no second place to set them.
- **One text for both platforms:** a title, which only YouTube shows, a caption and hashtags.
- **The Instagram cover is a frame of the video** that the user picks. YouTube chooses its own, because it takes only a separate picture, and only on channels verified by phone.
- **Changing a post means taking it back.** Postiz has no call that edits a post. "Take back" deletes it there and keeps the text here, and the user schedules it again.
- **YouTube videos are public and marked as not made for children.** YouTube asks for that answer. A channel for children must not use this step.
- **"Post now" is a post for two minutes after the upload**, so it goes the same way as a scheduled one and can be checked like it.

## Found in the code of Postiz

Read on 2026-12-26 in the owner's Postiz (v1.47.0), without creating a post. The real post of step 1 still has to confirm them.

- **A list of posts has no files** (newer versions add them only when asked). So each post carries the id of its upload as `storypilot_upload` in its settings. Postiz keeps unknown settings and returns them.
- **Cover and AI label:** `thumbnailTimestamp` (milliseconds) on the video, and `made_with_ai` in the settings of both platforms.
- **One post** opens at `<address>/p/<id>`, a preview of it.
- **A time that is over** makes Postiz post at once, both for a new post and after it was off.
- **The free slot** is UTC, without saying so.

## What the user needs

|                          | Postiz Cloud                                     | Postiz on an own server | Postiz on the same computer |
| ------------------------ | ------------------------------------------------ | ----------------------- | --------------------------- |
| Cost                     | From $29 a month for 5 channels, 7 days of trial | The server              | None                        |
| Meta and Google apps     | Ready, the user presses connect                  | The user makes them     | The user makes them         |
| Storage for Instagram    | Ready                                            | A public address        | Cloud storage such as R2    |
| Computer off at the time | Posts                                            | Posts                   | Does not post               |

Prices and limits are from the [Postiz docs](https://docs.postiz.com/cloud/plans) on 2026-12-26. The Accounts page says these differences in short, so nobody installs Postiz on their own computer and expects it to post while that is off.

## In the app

**Accounts page** (now "Not built yet").

- "Connect Postiz" asks for Postiz Cloud or an own address, and the API key. It is saved only after Postiz accepted the key.
- Then the page lists the Instagram and YouTube channels that are connected in Postiz. Other platforms are left out. A channel that is switched off there says so.
- "Add a channel" opens Postiz, where channels are connected.

**Projects.** The "⋯" menu of a project gets "Channels", like "Characters" today. It chooses where the stories of the project go.

**Episode page.** A seventh tab, **Publish**, after Video. From top to bottom:

1. What is missing: a current video, Postiz, or a channel of the project.
2. The text: "Write the text" asks the chosen chat service. The title, caption and hashtags can be edited, and "Write again" takes a note.
3. The cover for Instagram: a slider over the video.
4. One row for each channel of the project: a tick, and a time that starts at its next free slot. The time is in the time zone of the computer, which the row names.
5. "Schedule" and "Post now". Both name the channels, and both are the approval.

After that, each channel shows its post: waiting with its time, posted with its link, or failed with the reason of Postiz. A waiting post has "Take back". Every post has "Open in Postiz".

**Schedule page** (now "Not built yet"). All posts of all stories: what goes out next, what failed, and what is out.

## How it works

### Connecting

- The address and key are one encrypted file, made with `createEncryptedStore`. The key never reaches the UI, and it goes only to the address it was saved for. Plain http is allowed only on the same computer, as for the services.
- The API is `https://api.postiz.com/public/v1` for the cloud, and `<address>/api/public/v1` otherwise.
- Connecting, changing and removing Postiz are not commands, because a key opens the user's channels.
- While posts wait or are being sent, an address or key that does not show the same channels is refused, because all of those posts would look removed. A new key for the same workspace is fine. "Disconnect" says to take the posts back first. When Postiz is gone for good, the user can disconnect anyway, after a warning that waiting posts may still go out. The rule for a post that is gone then applies to them.

### The text

- It is one message to the chat service through `ChatWriter`, with the script, the language and the vote. It explains everything itself, because the chat can be new. The answer is JSON in a code block, checked with Zod.
- The caption must not give away the ending, and it ends with the vote question.
- Limits: title 100 characters (YouTube), caption with hashtags 2,200 (Instagram), 3 to 5 hashtags. They are kept in one file, and the form counts.
- Reading and saving the text are commands, so an agent can write it too. Writing it with the chat service is not, like the script.

### Scheduling

"Schedule" sends everything the user saw: the text, the cover, and each channel with its time. The main process uses exactly that, so nothing that an agent changes in between goes out. **This must never become a command.**

One job runs at a time and can be stopped until the first post is created:

1. Check that the video is current and the times are not over.
2. Upload the video to Postiz once. The answer has its id and address. Instagram fetches the video from there, so when it is not a public https address, the Instagram posts are refused with the reason.
3. For each channel: check its time again, because the upload can take minutes. A time that is over is not sent, and the user picks another. Then save the post here as "sending" with the id of the upload, create it in Postiz, and save its Postiz id. Each channel is **a request of its own**, because Postiz deletes all posts of one request together.

A failure at one channel does not touch the others. It says which ones are scheduled.

### Never twice

Each upload has its own id, and each post carries it. So a post is recognized by its channel and its upload, without comparing texts.

- **A lost answer.** When a request ends without an answer, the post stays "sending". Before anything is sent to that channel again, StoryPilot asks Postiz for the posts of the weeks around that time, at the earliest a minute after the request ended, because Postiz may still be working on it. If a post has this upload, StoryPilot takes over its id. If none has, the post becomes "not sent", and the user can schedule it again. When Postiz cannot be reached, it stays "sending" and the button stays off. The same check runs at the next start of the app.
- **Take back** first asks for the current state. Only a post that still waits is deleted. One that is out is shown as posted. Postiz would delete its own entry only, and the video would stay online.
- **A failed post** that has a link counts as posted. For one without a link, StoryPilot shows the reason and asks the user to look at the channel first. Only then it can be scheduled again, and only by the user.
- **A post that is gone from Postiz** frees its channel only when it was never seen as posted and its time is not over. Otherwise the user has to say that it is not online.

One episode has at most one post for each channel that waits, is being sent, or is out. There is no "Post again" in this step.

### What is true

Postiz is right about a post, and StoryPilot keeps the last answer. It asks when the Publish tab or the Schedule page opens, and on "Refresh", never in the background. The docs of Postiz disagree on its limit (30 or 90 requests an hour), so one question covers all posts of a range of dates.

- A time or state that was changed in Postiz is taken over.
- A post that is no longer there is shown as "Removed in Postiz", with the rule above.
- When Postiz does not answer, the last known state stays, with the time it was read.

### What is saved

| Table              | Content                                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `project_channels` | Which channels a project uses: the Postiz id, the platform and the name                                                        |
| `episode_texts`    | Title, caption, hashtags and the cover frame of an episode                                                                     |
| `episode_posts`    | One row for each episode and channel: time, state, the ids of the upload and the post, link, problem, and the key of the video |

- The key of the video tells when a waiting post has an older video than the episode. The row says so, and "Take back" is the way to replace it. Postiz has its own copy, so making a new video here breaks nothing.
- An episode with a waiting or "sending" post cannot be deleted, nor its story, because the post would still go out. It says to take the post back first. Posts that are out stay online after a deletion.
- The link of a post is what counting votes will need later.

## Where the code goes

| Place                                            | What                                                                              |
| ------------------------------------------------ | --------------------------------------------------------------------------------- |
| `packages/social` (new)                          | The Postiz client: channels, free slot, upload, create, list, delete. No Electron |
| `packages/db/src/posts`                          | The tables above                                                                  |
| `packages/core/src/publish`                      | The prompt and schema of the text, the job, the check, the commands               |
| `apps/desktop/src/main/publish`                  | The encrypted connection, the handlers                                            |
| `apps/desktop/src/renderer/src/features/publish` | The tab, the two pages                                                            |

`apps/desktop` already has a feature called `accounts`, for Google accounts in Chrome. So the code says "channel" for Instagram and YouTube.

story-animator has a working client in Python (`packages/social/src/studio_social/publish`). `postiz.py` and `posts.py` are the source for the client and the request.

## Build order

Each step after the first ends with a working app and its tests.

1. **A real post**, with a script and the owner's Postiz, before anything else is built. One video goes to YouTube as unlisted, and to Instagram, where it is public. The owner picks the video and the channel first. It answers:
   - Does the cover frame and the AI label work with the version of Postiz that runs there?
   - Can a post be found again by its channel and upload?
   - Is there an address that opens one post? The docs name only the calendar (`/launches`).
   - What does Postiz do with a post whose time passed while it was off, and with one that is created for a time in the past?
2. **Connecting:** the client, the Accounts page, the channels of a project.
3. **The text:** the table, the message, the form.
4. **Scheduling:** the job, the check after a lost answer, "Take back", the rest of the tab.
5. **The Schedule page**, and the rule for deleting.
6. **Try it in the app** with the owner's Postiz and one episode.

Tests use a local stand-in for Postiz that can fail before and after it saved a post. The most important ones: a lost answer never makes a second post, a post that went out meanwhile is not taken back, one failed channel leaves the others, and what is sent is what the user saw.

## Approaches

| Approach                                                 | Trade-off                                                                                                                                 |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Postiz for scheduling, direct posting later** (chosen) | Least to build, and with the cloud the computer can be off. It costs money or a hard setup, and nobody posts without Postiz until stage 2 |
| Direct posting with an own scheduler                     | No other service. But two sign-ins, two uploads and a scheduler to build, and Instagram posts only while the computer is on               |
| One shared StoryPilot app for everyone                   | The easiest for users. But Meta wants a review and a verified business, and the secret of the app needs a server                          |
| Posting through the user's Chrome                        | No developer apps. But it breaks with every change of the pages, and the channel itself is at risk                                        |

## Known limits

- After a missed time, Postiz decides. StoryPilot cannot ask the user first. Step 1 of the build order finds out what an own Postiz does.
- StoryPilot does not notice a failed post while it is closed or on another page.
- The key of Postiz opens everything in that workspace. It cannot be limited to some channels.

## Stage 2: posting directly

Not designed yet. Read on the official pages on 2026-12-26:

- **Instagram** takes a file from the computer only with [`upload_type=resumable`](https://developers.facebook.com/documentation/instagram-platform/content-publishing/resumable-uploads), and only for apps with Facebook Login for Business. So the account must be a professional one, linked to a Facebook Page. An app for accounts that the user owns or manages needs [no review](https://developers.facebook.com/documentation/instagram-platform/overview).
- Meta says that what an app posts in development mode is seen only by people with a role on it. The notes of story-animator say its app works in that mode. This needs a test.
- A [Page token](https://developers.facebook.com/documentation/facebook-login/guides/access-tokens/get-long-lived) made from a long-lived user token has no end date.
- **YouTube** no longer [locks uploads](https://developers.google.com/youtube/v3/revision_history) of unverified projects to private. The Google app must be "In production", because tokens of an app in "Testing" end after 7 days.
- Each user would make their own Meta and Google app, with a guide.
