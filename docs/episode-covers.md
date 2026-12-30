# Episode covers

Every episode can have a cover: a 9:16 picture with its episode label, title and hook burned on
it, shown as the Instagram and YouTube thumbnail when the episode is published. It is optional.
Without an approved cover, publishing falls back to the cover-frame slider that already exists on
the Publish tab.

A cover has one background picture, chosen in one of two ways:

- **Upload** the user's own picture.
- **Generate** one with the story's chosen picture service, built from the story's approved
  character and place pictures, with no text on it, in `9:16` at `2k`.

The texts default to the episode's own label (for example "Episode 3"), its script's title, and
its hook, read from the approved script or version of that language. The user can change any of
them; an empty text puts the default back. Saving a background or a text renders the cover again
with `ffmpeg` and `libass`, in the Vazirmatn ExtraBold font so it covers both Persian and Latin
scripts, and withdraws the approval.

This works the same for every story and every language in `LANGUAGES`
(`packages/db/src/episodes/languages.ts`): nothing here is specific to one story or one language.

## Approval

A rendered cover needs the user's own approval before publishing can use it, on the Cover tab of
the episode. Any later change to the background or a text withdraws it again, the same way a
character sheet or a place picture does.

## Publishing

When the approved cover of the language being published exists, the publisher uploads it to Postiz
on its own and sends it as the post's `thumbnail`, instead of cutting a frame from the video with
`thumbnailTimestamp`. Some Postiz setups refuse to upload a picture on its own; when that happens,
the publisher falls back to a copy of the video with the cover as a roughly 0.2 second first frame,
and uploads that instead. The original saved video is never changed.

## MCP

The read and the approval are commands; making or changing a cover is a tool, because it can take
time or touch a file. Dots become underscores in the name.

| Name                               | Kind    | What it does                                                                                    |
| ---------------------------------- | ------- | ----------------------------------------------------------------------------------------------- |
| `episodeCovers_get`                | command | The cover of an episode in one language: its background, texts, status, problem and approval.   |
| `episodeCovers_list`               | command | The cover of an episode in every language it can be told in.                                    |
| `episodeCovers_approve`            | command | Approves the finished cover, so publishing uses it. `approved: false` without a finished cover. |
| `episodeCovers_generateBackground` | tool    | Asks the picture service for a new background. Starts a job; `episodeCovers_get` reports it.    |
| `episodeCovers_setTexts`           | tool    | Changes the episode label, title or hook. An empty text puts its default back.                  |
| `episodeCovers_uploadBackground`   | tool    | Uses a local picture file as the background.                                                    |
