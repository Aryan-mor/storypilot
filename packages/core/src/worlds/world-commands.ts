import { z } from "zod";
import { WORLD_IDS } from "@packages/db/worlds/worlds";
import { defineCommand } from "../define-command";
import { kindsOf, WORLDS } from "./worlds";

export const WORLD_COMMANDS = {
  "worlds.list": defineCommand({
    description:
      "List the worlds. A world says how a story is drawn. Each story, character and place belongs to one, and an episode takes only characters and places of the world of its story. kinds are the kinds of character that a world has.",
    effect: "read",
    input: z.object({}),
    run: () =>
      WORLD_IDS.map((id) => ({
        id,
        kinds: kindsOf(id),
        name: WORLDS[id].name,
      })),
  }),
};
