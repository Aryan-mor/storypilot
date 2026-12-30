import { access, readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";

/** WanGP changes every few days. This is the version that was tested, and the only one that runs. */
export const WANGP_COMMIT = "2f8de1aa48df28b53c6e7b0a775895307c83e584";

const SHORT_COMMIT = 7;
const PROGRAM = "wgp.py";
const MODEL_FOLDER = "ckpts";
const MODEL_FILES = [
  "ltx-2.5-22b-distilled_diffusion_model_int8_convrot.safetensors",
  "gemma4-12b-ltx-v1/gemma4-12b-ltx-v1_int8_convrot.safetensors",
];
/** The names that WanGP's own installers use. */
const PYTHON_FOLDERS = ["env_uv", "venv", ".venv", "env", "environment"];
const PYTHON_FILES =
  process.platform === "win32" ? ["Scripts/python.exe", "python.exe"] : ["bin/python"];
const ONEDRIVE = ["OneDrive", "OneDriveConsumer", "OneDriveCommercial"];

export interface WangpFolder {
  python: string;
}

const isThere = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    () => false,
  );

const isInside = (folder: string, parent: string): boolean => {
  const relative = path.relative(parent, folder);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
};

/** The models are large and are read all the time, so they have to be on a drive of this computer. */
const mustBeLocal = (folder: string): void => {
  if (folder.startsWith("\\\\")) {
    throw new Error("This folder is on the network. Choose one on a drive of this computer");
  }
  const clouds = ONEDRIVE.flatMap((name) => process.env[name] ?? []);
  if (clouds.some((cloud) => isInside(folder, cloud))) {
    throw new Error("This folder is in OneDrive. Choose one outside of it");
  }
};

const findPython = async (folder: string): Promise<string | undefined> => {
  const candidates = PYTHON_FOLDERS.flatMap((name) =>
    PYTHON_FILES.map((file) => path.join(folder, name, file)),
  );
  for (const candidate of candidates) {
    if (await isThere(candidate)) {
      return candidate;
    }
  }
  return undefined;
};

/** Read from the files of git, which does not have to be installed. */
const readCommit = async (folder: string): Promise<string | undefined> => {
  const read = (file: string) =>
    readFile(path.join(folder, ".git", file), "utf8").catch(() => undefined);
  const head = (await read("HEAD"))?.trim();
  const branch = head?.startsWith("ref: ") ? head.slice("ref: ".length) : undefined;
  if (!branch) {
    return head;
  }
  const packed = (await read("packed-refs"))?.split("\n");
  return (
    (await read(branch))?.trim() ??
    packed?.find((line) => line.endsWith(` ${branch}`))?.split(" ")[0]
  );
};

/** Finds out whether WanGP can run from this folder. Throws what the user has to do first. */
export const readWangpFolder = async (folder: string): Promise<WangpFolder> => {
  const real = await realpath(folder).catch(() => undefined);
  if (real === undefined || !(await stat(real)).isDirectory()) {
    throw new Error("The folder of WanGP is no longer there. Choose it again");
  }
  mustBeLocal(real);
  if (!(await isThere(path.join(real, PROGRAM)))) {
    throw new Error(`This is not a folder of WanGP: it has no ${PROGRAM}`);
  }
  const commit = await readCommit(real);
  if (commit !== WANGP_COMMIT) {
    const found = commit ? `is version ${commit.slice(0, SHORT_COMMIT)}` : "has no known version";
    throw new Error(
      `This WanGP ${found}. StoryPilot is tested with ${WANGP_COMMIT.slice(0, SHORT_COMMIT)}. In its folder, run: git checkout ${WANGP_COMMIT.slice(0, SHORT_COMMIT)}`,
    );
  }
  const python = await findPython(real);
  if (python === undefined) {
    throw new Error("WanGP has no Python of its own yet. Finish its installation first");
  }
  for (const file of MODEL_FILES) {
    if (!(await isThere(path.join(real, MODEL_FOLDER, file)))) {
      throw new Error(
        "The video model is not downloaded yet. Open WanGP, choose LTX-2.5 Distilled and make one video there",
      );
    }
  }
  return { python };
};
