import { useState } from "react";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { toHashtags } from "@packages/core/publish/publish-limits";
import type { Language } from "@packages/db/episodes/languages";

export interface DraftText {
  caption: string;
  coverMs: number;
  /** As typed, in one line. */
  hashtags: string;
  title: string;
}

const toDraft = (saved: CommandOutput<"publish.getText">): DraftText => ({
  caption: saved?.caption ?? "",
  coverMs: saved?.coverMs ?? 0,
  hashtags: saved?.hashtags.join(" ") ?? "",
  title: saved?.title ?? "",
});

/** Without the fields that are saved now. What was typed meanwhile stays. */
const unsaved = (edits: Partial<DraftText>, sent: DraftText): Partial<DraftText> =>
  Object.fromEntries(
    Object.entries(edits).filter(([field, value]) => sent[field as keyof DraftText] !== value),
  );

/** What the user typed, over the saved text. It is saved when a field is left. */
export const useDraftText = (
  episodeId: string,
  saved: CommandOutput<"publish.getText">,
  onChanged: () => Promise<void>,
  language?: Language,
) => {
  const [edits, setEdits] = useState<Partial<DraftText>>({});
  const [problem, setProblem] = useState("");
  const draft = { ...toDraft(saved), ...edits };

  const change = (part: Partial<DraftText>): void => {
    setEdits((old) => ({ ...old, ...part }));
  };

  /** Drops what was typed, for a text that is written anew. */
  const reset = (): void => {
    setEdits({});
    setProblem("");
  };

  const save = async (): Promise<void> => {
    if (Object.keys(edits).length === 0) {
      return;
    }
    const { caption, coverMs, hashtags, title } = draft;
    const result = await window.storypilot.run("publish.saveText", {
      coverMs,
      episodeId,
      language,
      text: { caption, hashtags: toHashtags(hashtags), title },
    });
    setProblem(problemOf(result));
    if (result.ok) {
      await onChanged();
      setEdits((old) => unsaved(old, draft));
    }
  };

  return { change, draft, problem, reset, save };
};
