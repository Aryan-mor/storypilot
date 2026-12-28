import type { PictureFile } from "@packages/protocol/files";
import type { PictureStep } from "@packages/protocol/picture-options";
import type { PictureRequest } from "@packages/protocol/pictures";
import { isTrueSoon, pause } from "../../page/dom";
import { addReferences, checkComposer, clearComposer, turnAgentOff, writePrompt } from "./composer";
import { downloadPicture } from "./download-picture";
import { applySettings } from "./settings";
import { scrollToNewest, tilePictureIds } from "./tiles";
import { waitForPicture } from "./wait-for-picture";

const GRID_TIMEOUT_MS = 10_000;

/** An uploaded reference also becomes a tile, which must not look like the finished picture. */
const settleGrid = async (
  before: ReadonlySet<string>,
  references: number,
  signal: AbortSignal,
): Promise<void> => {
  const isShown = (): boolean =>
    [...tilePictureIds()].filter((id) => !before.has(id)).length >= references;
  await isTrueSoon(isShown, GRID_TIMEOUT_MS, signal);
};

interface MakePictureOptions {
  /** Called right before the picture is started. */
  commit: () => void;
  onStep: (step: PictureStep) => void;
  references: readonly PictureFile[];
  request: PictureRequest;
  signal: AbortSignal;
}

/** Prepares everything in the open project, then starts the picture and waits for it. */
export const makePicture = async ({
  commit,
  onStep,
  references,
  request,
  signal,
}: MakePictureOptions): Promise<PictureFile> => {
  onStep("preparing");
  await turnAgentOff(signal);
  await clearComposer(signal);
  // The tab is used again, and only a grid at its top shows which picture is the new one.
  scrollToNewest();
  const before = tilePictureIds();
  const uploaded = await addReferences(references, signal);
  await settleGrid(before, uploaded, signal);
  await writePrompt(request.prompt, signal);
  await applySettings(request, signal);
  // Before the check, so that the check and the press stay together.
  await pause(signal);
  const checkPrompt = (): Promise<void> => checkComposer(request.prompt, references.length, signal);
  await checkPrompt();

  commit();
  const picture = await waitForPicture({ checkPrompt, onStep, signal });
  onStep("saving");
  return downloadPicture(picture, request.shape, signal);
};
