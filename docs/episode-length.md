# Episode length

Each story has its own episode length. The minimum is how long the spoken lines should last. The
maximum is the whole finished video, including pauses and the end card.

A new story starts at **60** and **180** seconds, so the video stays within 3 minutes. Instagram does
not recommend Reels longer than 3 minutes to new audiences. You can change both values on the story
page.

## What the writer is asked for

The script prompt aims the spoken lines a little under the maximum:

- A title card (`to_be_continued` or `end_of_story`) is reserved at 5 seconds, the shortest card in
  the renderer.
- A vote card reads the question, how to vote, and 2 or 3 options, so 15 seconds are reserved. The
  writer is also asked to keep the question and options short.
- The renderer adds 0.15 seconds before and 0.35 seconds after every shot, and 0.3 seconds between
  lines of the same shot. A tenth of the time before the end card is reserved for those pauses.

With the defaults, a question episode is asked for about 60 to 148 seconds of speech. A title-card
episode is asked for about 60 to 157 seconds. Shot-count guidance scales with that spoken range.

The same limits go into new scripts, changes, director checks and extra-language rewrites. Making the
video refuses a finished timeline longer than the story maximum.

## Validation

Both values must be whole seconds of at least 1. The minimum must be less than the maximum, and the
minimum must not exceed the spoken length that still fits after the pauses and a vote card.

## MCP

Every command is also an MCP tool. Dots become underscores in the tool name.

| Tool                | What it does                                              |
| ------------------- | --------------------------------------------------------- |
| `stories_get`       | Reads one story, including `minSeconds` and `maxSeconds`. |
| `stories_setLength` | Sets one or both values. The other stays as it is.        |
| `stories_list`      | Lists stories, including the same length fields.          |
