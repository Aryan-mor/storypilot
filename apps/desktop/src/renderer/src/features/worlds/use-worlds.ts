import { useLoaderData } from "@tanstack/react-router";
import type { CommandOutput } from "@packages/core/commands";
import type { WorldId } from "@packages/db/worlds/worlds";

export type WorldView = CommandOutput<"worlds.list">[number];
export type KindView = WorldView["kinds"][number];

/** The worlds of the app and of the user, loaded with every page. */
export const useWorlds = (): readonly WorldView[] => useLoaderData({ from: "__root__" }).worlds;

export const useWorldName = (): ((id: WorldId) => string) => {
  const worlds = useWorlds();
  return (id) => worlds.find((world) => world.id === id)?.name ?? "";
};
