import { z } from "zod";
import { CHARACTER_COMMANDS } from "./characters/character-commands";
import { LOOK_COMMANDS } from "./characters/look-commands";
import { COVER_COMMANDS } from "./covers/cover-commands";
import type { CommandEffect, CoreContext } from "./define-command";
import { EPISODE_COMMANDS } from "./episodes/episode-commands";
import { HELPER_SKILL_COMMANDS } from "./helper-skills/helper-skill-commands";
import { PLACE_COMMANDS } from "./places/place-commands";
import { toProblem, type Problem } from "./problem";
import { PROJECT_COMMANDS } from "./projects/project-commands";
import { PUBLISH_COMMANDS } from "./publish/publish-commands";
import { SCRIPT_COMMANDS } from "./scripts/script-commands";
import { SHOT_COMMANDS } from "./scripts/shot-commands";
import { STORY_COMMANDS } from "./stories/story-commands";
import { STORYBOARD_COMMANDS } from "./storyboard/storyboard-commands";
import { TAKE_COMMANDS } from "./takes/take-commands";
import { VOICE_COMMANDS } from "./voice/voice-commands";
import { WORLD_COMMANDS } from "./worlds/world-commands";

const COMMANDS = {
  ...PROJECT_COMMANDS,
  ...STORY_COMMANDS,
  ...EPISODE_COMMANDS,
  ...HELPER_SKILL_COMMANDS,
  ...COVER_COMMANDS,
  ...CHARACTER_COMMANDS,
  ...LOOK_COMMANDS,
  ...PLACE_COMMANDS,
  ...SCRIPT_COMMANDS,
  ...STORYBOARD_COMMANDS,
  ...VOICE_COMMANDS,
  ...PUBLISH_COMMANDS,
  ...WORLD_COMMANDS,
  ...SHOT_COMMANDS,
  ...TAKE_COMMANDS,
};

type Commands = typeof COMMANDS;
export type CommandName = keyof Commands;
export type CommandInput<Name extends CommandName> = z.input<Commands[Name]["input"]>;
export type CommandOutput<Name extends CommandName> = ReturnType<Commands[Name]["run"]>;
export type CommandResult<Name extends CommandName> =
  Problem | { ok: true; value: CommandOutput<Name> };

interface CommandInfo {
  description: string;
  effect: CommandEffect;
  input: z.ZodType;
  name: string;
}

/** Every command, for callers that offer all of them, such as MCP. */
export const COMMAND_LIST: readonly CommandInfo[] = Object.entries(COMMANDS).map(
  ([name, { description, effect, input }]) => ({ description, effect, input, name }),
);

const commandNameSchema = z
  .string()
  .refine((name): name is CommandName => Object.hasOwn(COMMANDS, name), "Unknown command");

/** Runs a command for a caller that cannot be trusted to send the right name or input. */
export const runCommand = (
  context: CoreContext,
  name: unknown,
  input: unknown,
): CommandResult<CommandName> => {
  try {
    return { ok: true, value: COMMANDS[commandNameSchema.parse(name)].run(context, input) };
  } catch (error) {
    return toProblem(error);
  }
};
