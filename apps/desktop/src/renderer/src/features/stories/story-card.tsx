import { Clapperboard } from "lucide-react";
import type { Ref } from "react";
import { CardPicture } from "@/components/card-picture";
import { GalleryCard } from "@/components/gallery";
import { useWorldName } from "@/features/worlds/use-worlds";
import { countText } from "@/lib/count-text";
import { STORIES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { StoryActions } from "./story-actions";

export type ListedStory = CommandOutput<"stories.list">[number];

interface StoryCardProps {
  onChanged: () => Promise<void>;
  projectName: string;
  ref?: Ref<HTMLLIElement>;
  story: ListedStory;
}

export const StoryCard = ({ onChanged, projectName, ref, story }: StoryCardProps) => {
  const worldName = useWorldName();
  const { cover, episodeCount, id, title, world } = story;

  return (
    <GalleryCard
      actions={<StoryActions onChanged={onChanged} story={story} />}
      detail={[projectName, worldName(world), countText(episodeCount, "episode")]
        .filter(Boolean)
        .join(" · ")}
      picture={<CardPicture alt={title} icon={Clapperboard} picture={cover} />}
      shape="cover"
      title={title}
      to={`/${STORIES.slug}/${id}`}
      {...(ref ? { ref } : {})}
    />
  );
};
