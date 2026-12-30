import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PictureFile } from "@packages/pictures/picture-file";
import { PICTURE_EXTENSIONS } from "@packages/pictures/picture-options";
import { checkAnswer } from "./answer-text";
import { inJobFolder } from "./job-folder";
import type { PictureJob } from "./openrouter-picture";
import { toPictureFile } from "./picture-file";
import { runProgram, type Program } from "./run-command";
import type { Performer } from "./settings";
import type { AnswerJob } from "./write-answer";

const TIMEOUT_MS = 10 * 60 * 1000;
const PICTURE_NAMES = ["picture.png", "picture.jpg", "picture.jpeg", "picture.webp"] as const;
const ANSWER_NAME = "answer.txt";

const readIfThere = async (file: string): Promise<Buffer | undefined> => {
  try {
    return await readFile(file);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
};

const readPictureFrom = async (folder: string): Promise<PictureFile> => {
  for (const name of PICTURE_NAMES) {
    const bytes = await readIfThere(path.join(folder, name));
    if (bytes) {
      return toPictureFile(bytes);
    }
  }
  throw new Error(`The program ended, but it wrote no ${PICTURE_NAMES[0]}.`);
};

/** A command and a plugin differ only in how they are started. */
type ProgramPerformer = Extract<Performer, { type: "command" | "plugin" }>;

/**
 * A command also gets the request as text on its standard input, never as part of the command
 * line, so that a story cannot run commands. A plugin reads `request.json`.
 */
const run = (
  performer: ProgramPerformer,
  folder: string,
  text: string,
  signal: AbortSignal,
): Promise<string> => {
  const program: Program =
    performer.type === "command" ? { file: performer.command, shell: true } : performer.program;
  return runProgram(program, {
    cwd: folder,
    input: performer.type === "command" ? text : "",
    signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
  });
};

const pictureText = ({ request }: PictureJob, references: readonly string[]): string =>
  [
    "Make one picture.",
    request.prompt,
    `Shape (width:height): ${request.shape}`,
    `Size: about ${request.size.toUpperCase()}`,
    `Reference pictures in the current folder, in order: ${references.join(", ") || "none"}`,
    `Save the picture as ${PICTURE_NAMES[0]} in the current folder.`,
  ].join("\n\n");

export const makeProgramPicture = async (
  performer: ProgramPerformer,
  job: PictureJob,
  signal: AbortSignal,
): Promise<PictureFile> => {
  const files = job.references.map(({ bytes, mediaType }, index) => ({
    bytes,
    name: `reference-${String(index + 1)}.${PICTURE_EXTENSIONS[mediaType]}`,
  }));
  const references = files.map(({ name }) => name);
  return inJobFolder({ work: "picture", ...job.request, references }, files, async (folder) => {
    await run(performer, folder, pictureText(job, references), signal);
    return readPictureFrom(folder);
  });
};

const toTurns = ({ previous, prompt }: AnswerJob) => [
  ...previous.flatMap((turn) => [
    { role: "user", text: turn.prompt },
    { role: "assistant", text: turn.answer },
  ]),
  { role: "user", text: prompt },
];

const chatText = (messages: ReturnType<typeof toTurns>): string =>
  [
    ...(messages.length > 1
      ? messages.map(({ role, text }) => `${role === "user" ? "User" : "Assistant"}:\n${text}`)
      : messages.map(({ text }) => text)),
    `Write your answer to the file ${ANSWER_NAME} in the current folder, or print it.`,
  ].join("\n\n");

export const writeProgramAnswer = async (
  performer: ProgramPerformer,
  job: AnswerJob,
  signal: AbortSignal,
): Promise<string> => {
  const messages = toTurns(job);
  return inJobFolder({ messages, work: "chat" }, [], async (folder) => {
    const printed = await run(performer, folder, chatText(messages), signal);
    const written = await readIfThere(path.join(folder, ANSWER_NAME));
    return checkAnswer(written?.toString("utf8") ?? printed);
  });
};
