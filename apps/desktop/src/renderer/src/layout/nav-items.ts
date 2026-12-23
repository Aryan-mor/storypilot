import type { LucideIcon } from "lucide-react";
import {
  CHANNEL_SECTIONS,
  OVERVIEW,
  SETTINGS,
  STUDIO_SECTIONS,
  SYSTEM_SECTIONS,
  type Section,
} from "@/sections";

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

export const NAV_GROUPS: readonly NavGroup[] = [
  { items: [OVERVIEW, ...STUDIO_SECTIONS.map(toNavItem)], title: "Studio" },
  { items: CHANNEL_SECTIONS.map(toNavItem), title: "Channels" },
  { items: [...SYSTEM_SECTIONS.map(toNavItem), SETTINGS], title: "System" },
];
