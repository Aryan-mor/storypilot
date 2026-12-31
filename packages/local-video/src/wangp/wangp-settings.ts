import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { TakeJob } from "../engine";
import { TAKE_HEIGHT, TAKE_WIDTH } from "../take-format";

/** LTX-2.5, in the version that needs only 8 steps. */
const MODEL = "ltx2_25_22B_distilled";

const START_PICTURE = "S";
const START_AND_END_PICTURES = "SE";
/** The sound file drives the video, and is also its sound. */
const OWN_SOUND = "AS";
const FULL_STRENGTH = 1;

/** WanGP reads `[/...]` as an instruction, and an empty line as the start of another video. */
const plainPrompt = (prompt: string): string =>
  prompt.replaceAll("[/", "(").replaceAll(/\s+/g, " ").trim();

/** The settings file of one video, as WanGP's own form would write it. */
export const wangpSettings = ({ audio, endPicture, frames, picture, prompt, seed }: TakeJob) =>
  Object.fromEntries<number | string>([
    ["model_type", MODEL],
    ["prompt", plainPrompt(prompt)],
    ["image_prompt_type", endPicture === undefined ? START_PICTURE : START_AND_END_PICTURES],
    ["image_start", picture],
    ...(endPicture === undefined ? [] : ([["image_end", endPicture]] as const)),
    ["resolution", `${String(TAKE_WIDTH)}x${String(TAKE_HEIGHT)}`],
    ["video_length", frames],
    ["seed", seed],
    ...(audio === undefined
      ? []
      : ([
          ["audio_prompt_type", OWN_SOUND],
          ["audio_guide", audio],
          ["audio_scale", FULL_STRENGTH],
        ] as const)),
  ]);
export const CONFIG_FILE = "wgp_config.json";

/** What was tested, and nothing that a job started by another program should do. */
const FIXED_CONFIG = Object.fromEntries<boolean | number | readonly string[] | string>([
  ["transformer_quantization", "int8"],
  ["text_encoder_quantization", "int8"],
  ["video_profile", 4],
  ["video_container", "mp4"],
  ["video_output_codec", "libx264_8"],
  ["audio_output_codec", "aac_128"],
  ["enabled_plugins", []],
  ["keep_models_loaded", false],
  ["background_video_save", false],
  ["save_queue_if_crash", 0],
  ["save_queue_step_by_step", 0],
  ["notification_on_generation", false],
  ["notification_on_queue_complete", false],
  ["notification_on_queue_interrupted", false],
]);
/**
 * Writes the configuration of one job into its own folder, so that the user's stays as it is. It
 * starts from the user's, which knows where the models are.
 */
export const writeConfig = async (wangpFolder: string, configFolder: string): Promise<void> => {
  await mkdir(configFolder, { recursive: true });
  const own = await readFile(path.join(wangpFolder, CONFIG_FILE), "utf8").catch(() => undefined);
  // Without a configuration WanGP makes one, with everything that it needs.
  if (own === undefined) {
    return;
  }
  const config = { ...z.looseObject({}).parse(JSON.parse(own)), ...FIXED_CONFIG };
  await writeFile(path.join(configFolder, CONFIG_FILE), JSON.stringify(config, null, 2));
};
