import {
  AudioLines,
  Images,
  MessageCircleReply,
  PenLine,
  Send,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

interface Stage {
  description: string;
  icon: LucideIcon;
  title: string;
}

/** The steps of one episode, in order. */
export const STAGES: readonly Stage[] = [
  {
    description: "Introduce the characters. Flow draws a reference sheet for each one.",
    icon: UsersRound,
    title: "Characters",
  },
  {
    description: "Write the story with Gemini and approve the script.",
    icon: PenLine,
    title: "Script",
  },
  {
    description: "Flow draws one picture for each scene, with the same faces and places.",
    icon: Images,
    title: "Scenes",
  },
  {
    description: "The app voices the script and turns the pictures into a video with subtitles.",
    icon: AudioLines,
    title: "Voice and video",
  },
  {
    description: "Approve the caption and time. The video goes to Instagram and YouTube.",
    icon: Send,
    title: "Publish",
  },
  {
    description: "Answer comments and count the votes that choose the next episode.",
    icon: MessageCircleReply,
    title: "Audience",
  },
];
