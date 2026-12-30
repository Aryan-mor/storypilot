import { expect, vi } from "vitest";
import type { PictureFile } from "@packages/pictures/picture-file";
import type { Problem } from "../problem";
import { createPictureMaker, type PictureMaker } from "./picture-maker";
import type { PictureHooks, PictureSource, PictureTask } from "./picture-source";

export const PICTURE: PictureFile = { bytes: Uint8Array.from([1, 2, 3]), mediaType: "image/jpeg" };

/** Saving a file can take long while the other packages run their tests too. */
export const PATIENCE = { timeout: 5000 };

/** A reference picture by its size, which tells the test pictures apart. */
export const fileInfo = ({ bytes, mediaType }: PictureFile) => ({
  bytes: bytes.length,
  mediaType,
});

export interface FakeStart {
  hooks: PictureHooks;
  isStopped: boolean;
  references: ReturnType<typeof fileInfo>[];
  request: PictureTask["request"];
  target: PictureTask["target"];
}

export interface FakeSource {
  /** While set, nothing starts. */
  refusal?: Problem;
  source: PictureSource;
  /** What the app asked for, oldest first. */
  starts: FakeStart[];
}

/** For tests: a source that only writes down what it is asked. */
export const createFakeSource = (): FakeSource => {
  const starts: FakeStart[] = [];
  const fake: FakeSource = {
    source: {
      usesTabgate: true,
      start: ({ references, request, target }, hooks) => {
        if (fake.refusal) {
          return fake.refusal;
        }
        const started: FakeStart = {
          hooks,
          isStopped: false,
          references: references.map(fileInfo),
          request,
          target,
        };
        starts.push(started);
        return {
          ok: true,
          step: "opening",
          stop: () => {
            started.isStopped = true;
          },
        };
      },
    },
    starts,
  };
  return fake;
};

export interface FakePictures extends FakeSource {
  pictures: PictureMaker;
}

/** For tests: the picture maker with a fake source. */
export const createFakePictures = (folder: string, warning?: string): FakePictures => {
  const fake = createFakeSource();
  const pictures = createPictureMaker({
    folder,
    onChange: () => undefined,
    source: () => fake.source,
    warning,
  });
  return Object.assign(fake, { pictures });
};

export const lastStartOf = ({ starts }: FakeSource): FakeStart => {
  const last = starts.at(-1);
  if (!last) {
    throw new Error("Nothing was started.");
  }
  return last;
};

/** Sends the finished picture back and waits until it is saved. */
export const deliver = async (fake: FakePictures): Promise<void> => {
  const count = fake.starts.length;
  lastStartOf(fake).hooks.onFile(PICTURE);
  await vi.waitFor(() => {
    // A queue can start the next picture at once, which also means that this one is saved.
    const isSaving = fake.pictures.state().state === "working" && fake.starts.length === count;
    expect(isSaving).toBe(false);
  }, PATIENCE);
};
