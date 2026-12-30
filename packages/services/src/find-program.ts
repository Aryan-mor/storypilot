import { access } from "node:fs/promises";
import path from "node:path";

const WINDOWS_EXTENSIONS = [".COM", ".EXE", ".BAT", ".CMD"];

const exists = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    () => false,
  );

/** The program a command line starts, without its options. */
export const programOf = (command: string): string => {
  const trimmed = command.trim();
  if (trimmed.startsWith('"') || trimmed.startsWith("'")) {
    const quote = trimmed[0] ?? '"';
    const end = trimmed.indexOf(quote, 1);
    return end === -1 ? trimmed.slice(1) : trimmed.slice(1, end);
  }
  return trimmed.split(/\s+/, 1)[0] ?? "";
};

const withExtensions = (file: string): string[] => {
  if (process.platform !== "win32" || path.extname(file)) {
    return [file];
  }
  const extra = (process.env.PATHEXT ?? WINDOWS_EXTENSIONS.join(";"))
    .split(";")
    .filter(Boolean)
    .map((extension) => `${file}${extension}`);
  return [file, ...extra];
};

const inDirectory = async (directory: string, name: string): Promise<boolean> => {
  for (const candidate of withExtensions(path.join(directory, name))) {
    if (await exists(candidate)) {
      return true;
    }
  }
  return false;
};

/**
 * Whether the program of a command exists. Does not run the command, because it can do anything
 * the user can.
 */
export const findProgram = async (command: string): Promise<boolean> => {
  const program = programOf(command);
  if (!program) {
    return false;
  }
  if (program.includes("/") || program.includes("\\") || path.isAbsolute(program)) {
    for (const candidate of withExtensions(program)) {
      if (await exists(candidate)) {
        return true;
      }
    }
    return false;
  }
  const directories = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  for (const directory of directories) {
    if (await inDirectory(directory, program)) {
      return true;
    }
  }
  return false;
};
