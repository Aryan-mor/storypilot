import { useId } from "react";
import { Checkbox } from "@packages/ui/components/checkbox";
import { Input } from "@packages/ui/components/input";
import { Label } from "@packages/ui/components/label";
import type { ChannelChoice } from "./channel-choices";
import { PLATFORM_TITLES } from "./post-labels";

interface ChannelRowProps {
  choice: ChannelChoice;
  onTick: (isChosen: boolean) => void;
  onTime: (time: string) => void;
  timeZone: string;
}

export const ChannelRow = ({ choice, onTick, onTime, timeZone }: ChannelRowProps) => {
  const id = useId();
  const { channel, isChosen, isOff, time } = choice;

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
      <div className="flex min-w-0 flex-1 basis-48 items-center gap-2">
        <Checkbox
          checked={isChosen}
          disabled={isOff}
          id={id}
          onCheckedChange={(next) => {
            onTick(next === true);
          }}
        />
        <Label htmlFor={id}>
          <bdi>{channel.name}</bdi>
          <span className="font-normal text-muted-foreground">
            {PLATFORM_TITLES[channel.platform]}
            {isOff ? ", switched off in Postiz" : ""}
          </span>
        </Label>
      </div>
      <Input
        aria-label={`Time for ${channel.name}, ${timeZone}`}
        className="w-auto dark:[color-scheme:dark]"
        disabled={!isChosen}
        onChange={(event) => {
          onTime(event.target.value);
        }}
        type="datetime-local"
        value={time}
      />
      <span className="text-xs text-muted-foreground">{timeZone}</span>
    </li>
  );
};
