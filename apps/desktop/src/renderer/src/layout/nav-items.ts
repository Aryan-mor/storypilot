import { useLoaderData } from "@tanstack/react-router";
import { Puzzle, type LucideIcon } from "lucide-react";
import {
  CHANNEL_SECTIONS,
  OVERVIEW,
  SETTINGS,
  STUDIO_SECTIONS,
  SYSTEM_SECTIONS,
  type Section,
} from "@/sections";
import type { PluginInfo } from "@packages/services/service-types";

export interface NavItem {
  icon: LucideIcon;
  path: string;
  title: string;
}

export interface NavGroup {
  items: readonly NavItem[];
  title: string;
}

const toNavItem = ({ icon, slug, title }: Section): NavItem => ({ icon, path: `/${slug}`, title });

const toPluginItem = ({ id, name }: PluginInfo): NavItem => ({
  icon: Puzzle,
  path: `/plugins/${id}`,
  title: name,
});

const navGroups = (plugins: readonly PluginInfo[]): NavGroup[] => {
  const withPage = plugins.filter(({ settings }) => settings.length > 0);
  return [
    { items: [OVERVIEW, ...STUDIO_SECTIONS.map(toNavItem)], title: "Studio" },
    { items: CHANNEL_SECTIONS.map(toNavItem), title: "Channels" },
    ...(withPage.length > 0 ? [{ items: withPage.map(toPluginItem), title: "Plugins" }] : []),
    { items: [...SYSTEM_SECTIONS.map(toNavItem), SETTINGS], title: "System" },
  ];
};

/** The menu, with a page for each installed plugin that has settings. */
export const useNavGroups = (): readonly NavGroup[] =>
  navGroups(useLoaderData({ from: "__root__" }).plugins);
