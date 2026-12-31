import {
  BookOpenText,
  Cable,
  CalendarClock,
  Clapperboard,
  FolderKanban,
  Globe,
  LayoutDashboard,
  MapPin,
  MessageCircleReply,
  MessagesSquare,
  Settings,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export interface Section {
  icon: LucideIcon;
  /** What the section will do, for sections that are not built yet. */
  plans?: readonly string[];
  slug: string;
  summary: string;
  title: string;
}

export const OVERVIEW = { icon: LayoutDashboard, path: "/", title: "Overview" } as const;
export const SETTINGS = { icon: Settings, path: "/settings", title: "Settings" } as const;

export const PROJECTS = {
  icon: FolderKanban,
  slug: "projects",
  summary:
    "A project holds its stories, its characters and places, and the accounts they are posted to.",
  title: "Projects",
} as const satisfies Section;

export const WORLDS_SECTION = {
  icon: Globe,
  slug: "worlds",
  summary: "How your stories are drawn, and the kinds of character in them.",
  title: "Worlds",
} as const satisfies Section;

export const CHARACTERS = {
  icon: UserRound,
  slug: "characters",
  summary: "The people of all your projects, with their sheet and their looks.",
  title: "Characters",
} as const satisfies Section;

export const PLACES = {
  icon: MapPin,
  slug: "places",
  summary: "Where all your stories happen, with one picture of each place.",
  title: "Places",
} as const satisfies Section;

export const STORIES = {
  icon: Clapperboard,
  slug: "stories",
  summary: "Take a story from its first idea to a finished video.",
  title: "Stories",
} as const satisfies Section;

export const ACCOUNTS = {
  icon: UsersRound,
  slug: "accounts",
  summary: "The Instagram and YouTube channels StoryPilot posts to, through Postiz.",
  title: "Accounts",
} as const satisfies Section;

export const SCHEDULE = {
  icon: CalendarClock,
  slug: "schedule",
  summary: "When each finished video goes out.",
  title: "Schedule",
} as const satisfies Section;

export const HELPER_SKILLS = {
  icon: BookOpenText,
  slug: "helper-skills",
  summary: "Reusable rules and guides that the script writer, the checks and your agents use.",
  title: "Helper Skills",
} as const satisfies Section;

export const STUDIO_SECTIONS: readonly Section[] = [
  PROJECTS,
  WORLDS_SECTION,
  CHARACTERS,
  PLACES,
  STORIES,
  HELPER_SKILLS,
  {
    icon: MessagesSquare,
    plans: [
      "Continue each story's Gemini chat from here",
      "Pick a prepared task, such as suggesting a new story",
    ],
    slug: "chat",
    summary: "The Gemini chat of each story, next to the story itself.",
    title: "Chat",
  },
];

export const CHANNEL_SECTIONS: readonly Section[] = [
  ACCOUNTS,
  SCHEDULE,
  {
    icon: MessageCircleReply,
    plans: [
      "Describe who gets an answer and in what voice",
      "Send new comments to Gemini in groups",
      "Approve the answers before they are posted",
    ],
    slug: "comments",
    summary: "Read new comments and answer them in the voice of the channel.",
    title: "Comments",
  },
];

export const CONNECTIONS = {
  icon: Cable,
  plans: ["Add a Telegram bot for approvals"],
  slug: "connections",
  summary: "The services and tools that work with StoryPilot.",
  title: "Connections",
} as const satisfies Section;

export const SYSTEM_SECTIONS: readonly Section[] = [CONNECTIONS];

const ALL_SECTIONS = [...STUDIO_SECTIONS, ...CHANNEL_SECTIONS, ...SYSTEM_SECTIONS];

export const findSection = (slug: string): Section | undefined =>
  ALL_SECTIONS.find((section) => section.slug === slug);
