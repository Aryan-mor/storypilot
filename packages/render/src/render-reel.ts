import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { audioDirOf, sfxPath } from "./audio";
import { cardFilter, shotFilter, videoCardFilter, videoShotFilter } from "./camera";
import { cardDocument } from "./card";
import type { Clip } from "./clip";
import { lineCues, type Cue, type CueMode } from "./cues";
import { dipsOf, fadeInFilter, fadeOutFilter } from "./dip";
import { runFfmpeg } from "./ffmpeg";
import { cameraPath, type Stop } from "./follow-camera";
import { mustHaveFonts } from "./fonts";
import { FPS, SAMPLE_RATE } from "./format";
import { normalizeVoice, type LineLoudness } from "./loudness";
import type { Reel, SfxKind } from "./reel";
import { soundFilter, voiceTrack, type PlacedClip, type PlacedSfx } from "./sound";
import { subtitlesDocument } from "./subtitles";
import { reelTimeline, toSeconds, windowEnd, type ShotWindow, type Timeline } from "./timeline";

export interface ReelVoice {
  /** The narration of the vote card. */
  card: Clip;
  /** A clip for each line of each shot. */
  shots: readonly (readonly Clip[])[];
}

export interface RenderPaths {
  /** Folder holding built-in music and SFX files. Defaults to the package's own audio folder. */
  audioDir?: string | undefined;
  fontsDir: string;
  output: string;
  /** Holds the pieces of the video while it is made. */
  workDir: string;
}

export interface RenderOptions {
  /** Overrides the per-line loudness defaults. */
  loudness?: LineLoudness;
  /** Ends every ffmpeg process of this video. */
  signal?: AbortSignal | undefined;
  /** Called after each picture and after the vote card is made. */
  onPiece?: (done: number, total: number) => void;
}

interface Piece {
  file: string;
  filter: string;
  frames: number;
  image: string;
  isCard?: boolean;
  video?: string | undefined;
}

/** Each piece already uses several cores and a lot of memory. */
const PIECES_AT_ONCE = 3;
const videoArgs = (fps: number): string[] => [
  "-c:v",
  "libx264",
  "-pix_fmt",
  "yuv420p",
  "-r",
  String(fps),
];
/** The same quality for every frame, or a slow camera flickers and each keyframe flashes. */
const EVEN_QUALITY = "ipratio=1:pbratio=1:mbtree=0:keyint=1200";
/** Without B-frames, which come out softer and can offset concat start timestamps. */
const NO_BFRAMES = `${EVEN_QUALITY}:bframes=0`;
/** Nearly lossless, because the pieces are encoded once more at the end. */
const PIECE_QUALITY = ["-crf", "12", "-preset", "veryfast", "-x264-params", NO_BFRAMES];
const FINAL_PARAMS = ["-x264-params", NO_BFRAMES, "-movflags", "+faststart"];
const FINAL_QUALITY = ["-crf", "18", "-preset", "medium", ...FINAL_PARAMS];
const FINAL_AUDIO = ["-c:a", "aac", "-b:a", "192k", "-ar", String(SAMPLE_RATE)];

const runProcess = promisify(execFile);

const probeDuration = async (
  file: string,
  entry: readonly string[],
  signal: AbortSignal,
): Promise<number> => {
  const { stdout } = await runProcess(
    "ffprobe",
    ["-v", "error", ...entry, "-of", "csv=p=0", file],
    { signal, windowsHide: true },
  );
  const value = Number.parseFloat(stdout.trim());
  return Number.isFinite(value) ? value : 0;
};

const mustCoverFrames = async (piece: Piece, fps: number, signal: AbortSignal): Promise<void> => {
  if (!piece.video || piece.isCard) {
    return;
  }
  const streamDuration = await probeDuration(
    piece.video,
    ["-select_streams", "v:0", "-show_entries", "stream=duration"],
    signal,
  );
  const available =
    streamDuration > 0
      ? streamDuration
      : await probeDuration(piece.video, ["-show_entries", "format=duration"], signal);
  const required = piece.frames / fps;
  // Allow only half a frame of container rounding tolerance; never freeze-pad short clips.
  if (available < required - 0.5 / fps) {
    throw new Error(
      `Video shot ${path.basename(piece.video)} is ${available.toFixed(2)}s, shorter than required ${required.toFixed(2)}s (${String(piece.frames)} frames at ${String(fps)} fps)`,
    );
  }
};

const placeClips = (clips: readonly Clip[], { lineStarts }: ShotWindow): PlacedClip[] =>
  clips.map((clip, index) => ({ clip, start: lineStarts[index] ?? 0 }));

const shotCues = (clips: readonly Clip[], window: ShotWindow, mode: CueMode, fps: number): Cue[] =>
  clips.flatMap((clip, index) =>
    // A clip with its own sound can have no line at all.
    clip.text === ""
      ? []
      : lineCues(
          clip,
          window.lineStarts[index] ?? 0,
          window.lineStarts[index + 1] ?? windowEnd(window, fps),
          { mode },
        ),
  );

/** The filter of a shot, with the dips to black where a place or a time changes. Frames stay the same. */
const withDips = (filter: string, frames: number, fps: number, dips: PieceDips): string =>
  [
    filter,
    ...(dips.fadeIn ? [fadeInFilter(frames, fps)] : []),
    ...(dips.fadeOut ? [fadeOutFilter(frames, fps)] : []),
  ].join(",");

interface PieceDips {
  fadeIn: boolean;
  fadeOut: boolean;
}

/** For each shot, the way of the camera when it follows who speaks there. */
const listPaths = (
  { pace = "standard", shots }: Reel,
  timeline: Timeline,
  fps: number,
): (null | Stop[])[] =>
  shots.map(({ faces }, index) => {
    const window = timeline.shots[index];
    if (!faces || !window) {
      return null;
    }
    const lineStarts = window.lineStarts.map((seconds) => Math.round(seconds * fps) - window.start);
    return cameraPath({ faces, fps, frames: window.frames, lineStarts, pace });
  });

const listPieces = (reel: Reel, timeline: Timeline, fps: number): Piece[] => {
  const { pace, shots } = reel;
  const paths = listPaths(reel, timeline, fps);
  const { fadesIn, fadesOut } = dipsOf(shots.map(({ dipBefore }) => dipBefore === true));
  const pieces = shots.map(({ crop, flashback, framing, image, motion, video }, index) => {
    const frames = timeline.shots[index]?.frames ?? 0;
    const file = `shot-${String(index + 1)}.mp4`;
    const resolvedVideo = video ? path.resolve(video) : undefined;
    const dips = { fadeIn: fadesIn.has(index), fadeOut: fadesOut.has(index) };
    return {
      file,
      filter: withDips(
        resolvedVideo
          ? videoShotFilter(motion, frames, { flashback, pace })
          : shotFilter(motion, frames, { crop, flashback, framing, pace, path: paths[index] }),
        frames,
        fps,
        dips,
      ),
      frames,
      image: path.resolve(image),
      ...(resolvedVideo ? { video: resolvedVideo } : {}),
    };
  });
  const last = shots.at(-1);
  if (!last) {
    throw new Error("A video needs at least one picture");
  }
  const { frames } = timeline.card;
  const lastVideo = last.video ? path.resolve(last.video) : undefined;
  const filter = lastVideo
    ? videoCardFilter({ flashback: last.flashback })
    : cardFilter(last.motion, {
        crop: last.crop,
        flashback: last.flashback,
        framing: last.framing,
        pace,
        path: paths.at(-1),
      });
  return [
    ...pieces,
    {
      file: "card.mp4",
      filter,
      frames,
      image: path.resolve(last.image),
      isCard: true,
      ...(lastVideo ? { video: lastVideo } : {}),
    },
  ];
};

const inputArgsOf = ({ image, isCard, video }: Piece, fps: number): string[] => {
  if (video) {
    return isCard ? ["-sseof", "-0.15", "-i", video] : ["-i", video];
  }
  return ["-framerate", String(fps), "-i", image];
};

const renderPiece = async (
  piece: Piece,
  fps: number,
  cwd: string,
  signal: AbortSignal,
): Promise<Buffer> => {
  await mustCoverFrames(piece, fps, signal);
  return runFfmpeg(
    [
      ...inputArgsOf(piece, fps),
      ...["-vf", piece.filter, "-frames:v", String(piece.frames)],
      ...[...videoArgs(fps), ...PIECE_QUALITY, piece.file],
    ],
    { cwd, signal },
  );
};

/** One failed piece stops the others. Ends only when no piece is being made. */
const renderPieces = async (
  pieces: readonly Piece[],
  fps: number,
  cwd: string,
  { onPiece, signal }: RenderOptions,
): Promise<void> => {
  const failures: unknown[] = [];
  const stopOthers = new AbortController();
  const either = AbortSignal.any([stopOthers.signal, ...(signal ? [signal] : [])]);
  const waiting = [...pieces];
  let done = 0;
  const work = async (): Promise<void> => {
    try {
      for (let piece = waiting.shift(); piece; piece = waiting.shift()) {
        await renderPiece(piece, fps, cwd, either);
        done += 1;
        onPiece?.(done, pieces.length);
      }
    } catch (error) {
      failures.push(error);
      stopOthers.abort();
    }
  };
  await Promise.all(Array.from({ length: PIECES_AT_ONCE }, work));
  signal?.throwIfAborted();
  if (failures.length > 0) {
    throw failures[0];
  }
};

/** File by file, because `cp` cannot copy from inside a packed app. */
const copyFonts = async (from: string, to: string): Promise<void> => {
  await mkdir(to, { recursive: true });
  for (const name of await readdir(from)) {
    await writeFile(path.join(to, name), await readFile(path.join(from, name)));
  }
};

const flashbackCues = ({ shots }: Reel, timeline: Timeline, fps: number): Cue[] => {
  const cues: Cue[] = [];
  for (const [index, shot] of shots.entries()) {
    const caption = shot.flashbackCaption?.trim();
    const window = timeline.shots[index];
    if (!shot.flashback || !caption || !window) {
      continue;
    }
    const start = toSeconds(window.start, fps);
    const end = windowEnd(window, fps);
    const previous = cues.at(-1);
    if (previous?.text === caption && Math.abs(previous.end - start) < 0.05) {
      previous.end = end;
    } else {
      cues.push({ end, start, text: caption });
    }
  }
  return cues;
};

const collectSfx = (
  { shots }: Reel,
  timeline: Timeline,
  audioDir: string,
  fps: number,
): PlacedSfx[] => {
  const placed: PlacedSfx[] = [];
  const add = (kind: SfxKind, start: number): void => {
    const file = sfxPath(kind, audioDir);
    if (file) {
      placed.push({ file: path.resolve(file), start });
    }
  };
  for (const [index, shot] of shots.entries()) {
    const window = timeline.shots[index];
    if (!window) {
      continue;
    }
    const start = toSeconds(window.start, fps);
    const prevFlashback = index > 0 ? Boolean(shots[index - 1]?.flashback) : false;
    const isFlashback = Boolean(shot.flashback);
    const transitionWhoosh = isFlashback !== prevFlashback;
    if (transitionWhoosh) {
      add("whoosh", start);
    }
    const explicit = shot.sfx ?? "none";
    if (explicit !== "none" && !(transitionWhoosh && explicit === "whoosh")) {
      add(explicit, start);
    }
  }
  // If the last shot was a flashback, play a whoosh out as the card begins.
  if (shots.at(-1)?.flashback) {
    add("whoosh", toSeconds(timeline.card.start, fps));
  }
  return placed;
};

const writeTexts = async (
  reel: Reel,
  { shots: clips }: ReelVoice,
  timeline: Timeline,
  workDir: string,
  fps: number,
): Promise<void> => {
  const { card, hook, language, subtitleStyle } = reel;
  const mode: CueMode = subtitleStyle === "band" ? "sentences" : "chunks";
  const cues = timeline.shots.flatMap((window, index) =>
    shotCues(clips[index] ?? [], window, mode, fps),
  );
  const [first] = timeline.shots;
  const hookCue = hook && first ? { end: windowEnd(first, fps), start: 0, text: hook } : undefined;
  const flashbacks = flashbackCues(reel, timeline, fps);
  const cardWindow = {
    end: windowEnd(timeline.card, fps),
    start: toSeconds(timeline.card.start, fps),
  };
  await Promise.all([
    writeFile(
      path.join(workDir, "subtitles.ass"),
      subtitlesDocument(cues, hookCue, { flashbacks, style: subtitleStyle }),
    ),
    writeFile(path.join(workDir, "card.ass"), cardDocument(card, language, cardWindow)),
  ]);
};

const writeVoice = async (
  { card, shots }: ReelVoice,
  timeline: Timeline,
  workDir: string,
  fps: number,
): Promise<void> => {
  const placed = [
    ...timeline.shots.flatMap((window, index) => placeClips(shots[index] ?? [], window)),
    ...placeClips([card], timeline.card),
  ];
  const track = voiceTrack(placed, toSeconds(timeline.totalFrames, fps));
  await writeFile(path.join(workDir, "voice.pcm"), new Uint8Array(track.buffer));
};

const finish = async (
  pieces: readonly Piece[],
  seconds: number,
  fps: number,
  music: string | undefined,
  sfx: readonly PlacedSfx[],
  { output, workDir }: RenderPaths,
  signal?: AbortSignal,
): Promise<void> => {
  await writeFile(
    path.join(workDir, "pieces.txt"),
    pieces.map(({ file }) => `file '${file}'`).join("\n"),
  );
  const picture = ["-f", "concat", "-i", "pieces.txt"];
  const voice = ["-f", "s16le", "-ar", String(SAMPLE_RATE), "-ac", "1", "-i", "voice.pcm"];
  const theme = music ? ["-stream_loop", "-1", "-i", path.resolve(music)] : [];
  const sfxInputs = sfx.flatMap(({ file }) => ["-i", file]);
  const texts = ["subtitles.ass", "card.ass"].map((file) => `ass=filename=${file}:fontsdir=fonts`);
  // Reset concat PTS to 0 before CFR muxing so frame 0 is never duplicated (+1 frame shift).
  const filter = `[0:v]setpts=PTS-STARTPTS,${texts.join(",")}[picture];${soundFilter(seconds, music !== undefined, sfx)}`;
  const streams = ["-map", "[picture]", "-map", "[sound]", "-t", String(seconds)];
  const encoding = ["-fps_mode", "cfr", ...videoArgs(fps), ...FINAL_QUALITY, ...FINAL_AUDIO];
  await runFfmpeg(
    [
      ...picture,
      ...voice,
      ...theme,
      ...sfxInputs,
      "-filter_complex",
      filter,
      ...streams,
      ...encoding,
      path.resolve(output),
    ],
    { cwd: workDir, signal },
  );
};

/** Makes the finished video: moving pictures, voice, subtitles and the vote card. */
export const renderReel = async (
  reel: Reel,
  voice: ReelVoice,
  paths: RenderPaths,
  options: RenderOptions = {},
): Promise<void> => {
  const { audioDir = audioDirOf(import.meta.dirname), fontsDir, output, workDir } = paths;
  const fps = reel.fps ?? FPS;
  mustHaveFonts(fontsDir);
  await mkdir(workDir, { recursive: true });
  await mkdir(path.dirname(path.resolve(output)), { recursive: true });
  // ffmpeg runs inside the work folder, so no filter holds a Windows path that needs escaping.
  await copyFonts(fontsDir, path.join(workDir, "fonts"));

  const spoken = await normalizeVoice(voice, {
    loudness: options.loudness,
    signal: options.signal,
  });
  const timeline = reelTimeline(reel, spoken);
  const pieces = listPieces(reel, timeline, fps);
  const sfx = collectSfx(reel, timeline, audioDir, fps);
  await Promise.all([
    writeTexts(reel, spoken, timeline, workDir, fps),
    writeVoice(spoken, timeline, workDir, fps),
  ]);
  await renderPieces(pieces, fps, workDir, options);
  const seconds = toSeconds(timeline.totalFrames, fps);
  await finish(pieces, seconds, fps, reel.music, sfx, paths, options.signal);
};
