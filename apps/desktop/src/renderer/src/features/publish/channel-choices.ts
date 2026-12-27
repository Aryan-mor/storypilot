import { useState } from "react";
import type { ProjectChannel, Refreshed } from "../../../../shared/publish";

export interface ChannelChoice {
  channel: ProjectChannel;
  isChosen: boolean;
  isOff: boolean;
  /** As a `datetime-local` field has it, in the time zone of this computer. */
  time: string;
}

const pad = (value: number): string => String(value).padStart(2, "0");

export const toLocalTime = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** Which channels the user ticked, each with its time. It starts at the next free slot. */
export const useChannelChoices = (
  channels: readonly ProjectChannel[],
  { offChannels, slots }: Refreshed,
) => {
  const [ticks, setTicks] = useState<Partial<Record<string, boolean>>>({});
  const [times, setTimes] = useState<Partial<Record<string, string>>>({});

  const choices: ChannelChoice[] = channels.map((channel) => {
    const { channelId } = channel;
    const slot = slots[channelId];
    const isOff = offChannels.includes(channelId);
    return {
      channel,
      isChosen: !isOff && (ticks[channelId] ?? true),
      isOff,
      time: times[channelId] ?? (slot ? toLocalTime(slot) : ""),
    };
  });

  return {
    choices,
    setTick: (channelId: string, isChosen: boolean): void => {
      setTicks((old) => ({ ...old, [channelId]: isChosen }));
    },
    setTime: (channelId: string, time: string): void => {
      setTimes((old) => ({ ...old, [channelId]: time }));
    },
  };
};
