# Episode endings

Worktree `D:\projects\storypilot-multilingual`, branch `feat/multilingual`. Do not commit.

## Goal

When a script is written, the owner picks one ending:

- `question`: as today, 2–3 options and a vote card.
- `to_be_continued`: a hook, no vote.
- `end_of_story`: the story is resolved, no vote.

A story can have no questions, or questions only in some episodes. Existing and unspecified scripts stay `question`. Their recording keys and video keys stay the same.

`ending.ts` already means the previous episode. The new choice is `scripts.ending`.

## Data

Values: `question` | `to_be_continued` | `end_of_story`. Default `question`.

Column on `scripts` only. Extra-language rows keep `question` and `options`; those fields are used only when the source ending is `question`.

`question` and `options` stay NOT NULL. A question-free script stores `""` and `[]`.

Missing `ending` means `question`. A `question` script needs 2–3 options. The other endings omit question and options in schema, forms, approval, spoken script, voice, video, and publish.

## Migration

Folder name sorts after `20261229164013_multilingual` and origin/main `20261229164317_added_kinds`: `20261229170000_episode_endings` (or a later generated name that still sorts after `added_kinds`).

```sql
ALTER TABLE `scripts` ADD `ending` text DEFAULT 'question' NOT NULL;
```

Do not rebuild `scripts`. Drizzle applies folders by name. Snapshot `prevIds` on this branch points at multilingual. After merging `added_kinds`, point `prevIds` at that snapshot.

## Changing the ending

`scripts.setEnding` changes only the saved ending. It does not call Gemini and does not replace script ids.

- It withdraws the source-script approval.
- It withdraws extra-language approvals the same way other script edits do (`approvedAt` cleared, `needsReview` set).
- Switching to a question-free ending clears saved question and options on the source and on extra languages.
- Switching back to `question` leaves the script unapprovable until it has a question and 2–3 options. The owner fills them with `scripts.setVote`, or asks for changes.

The script form (first write and Write again) also has an ending picker, default `question`. Write again still rewrites the whole script. The card control does not.

`scripts.save` accepts and returns `ending`. Omitted `ending` stays `question`.

Approving stays out of the command list.

## Prompts and the next episode

Write, change, review, extra-language rewrite, and publish captions follow the ending.

- `to_be_continued`: the last line is a hook. No choice, no vote, no question or options in the JSON.
- `end_of_story`: the story is resolved. No cliffhanger, no vote.
- The next episode after a question-free approved script does not wait for votes and does not mention them. It still needs that script to be approved.

## Card, voice, video, caption

Question endings use a vote card whose every option is a numbered comment. Changing that spoken vote makes old question recordings and videos stale.

The other endings show a title card and speak only that title:

- to be continued: en `To be continued`, fa `ادامه دارد`
- end of story: en `The End`, fa `پایان`

No vote boxes. No like or comment call in the card, the voice, or the caption. Both languages.

If `episodes.language` is empty and `question` is empty, language detection uses the hook.

## Tests

Both languages. Migration of an existing script row to `question` with its vote text kept. Mixed story: question, then to be continued, then end of story. Question recording keys and video keys stay byte-identical. Question-free approval does not require a vote. A question with fewer than two options cannot be approved.
