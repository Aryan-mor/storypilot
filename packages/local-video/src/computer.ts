import { statfs } from "node:fs/promises";
import { freemem, totalmem } from "node:os";
import { readCard, type GraphicsCard } from "./graphics-card";

export interface Computer {
  /** Undefined without an NVIDIA card. */
  card: GraphicsCard | undefined;
  /** On the drive of the engine, which also keeps the videos. Undefined when it is not there. */
  freeDiskGb: number | undefined;
  freeMemoryGb: number;
  memoryGb: number;
}

const GB = 1024 ** 3;
const MB_PER_GB = 1024;

const readFreeDisk = async (folder: string): Promise<number | undefined> => {
  const drive = await statfs(folder).catch(() => undefined);
  return drive && (drive.bavail * drive.bsize) / GB;
};

export const readComputer = async (folder: string): Promise<Computer> => {
  const [card, freeDiskGb] = await Promise.all([readCard(), readFreeDisk(folder)]);
  return { card, freeDiskGb, freeMemoryGb: freemem() / GB, memoryGb: totalmem() / GB };
};

interface Limit {
  /** Below this it is not enough. */
  least: number;
  /** From here on it is known to work. */
  tested: number;
}

// Windows shows a little less than what is on the box, so each limit leaves room for that.
const CARD_MEMORY_GB: Limit = { least: 5.5, tested: 7.5 };
const MEMORY_GB: Limit = { least: 30, tested: 60 };
const OLDEST_DRIVER = 580;
const DISK_GB = 10;

const shown = (gb: number): string => `${String(Math.round(gb))} GB`;

/** Why this computer cannot make videos, or undefined when it can. */
export const findComputerProblem = ({
  card,
  freeDiskGb,
  memoryGb,
}: Computer): string | undefined => {
  if (!card) {
    return "No NVIDIA graphics card was found. Local video needs one with 8 GB of memory";
  }
  const cardGb = card.memoryMb / MB_PER_GB;
  if (cardGb < CARD_MEMORY_GB.least) {
    return `The graphics card has ${shown(cardGb)} of memory. Local video needs 8 GB`;
  }
  if (Number.parseInt(card.driver, 10) < OLDEST_DRIVER) {
    return `The NVIDIA driver ${card.driver} is too old. Update it to ${String(OLDEST_DRIVER)} or newer from nvidia.com/drivers`;
  }
  if (memoryGb < MEMORY_GB.least) {
    return `This computer has ${shown(memoryGb)} of memory (RAM). Local video needs 32 GB, and 64 GB is better`;
  }
  if (freeDiskGb !== undefined && freeDiskGb < DISK_GB) {
    return `The drive has only ${shown(freeDiskGb)} free. Local video stops below ${shown(DISK_GB)}`;
  }
  return undefined;
};

/** What may make it slow or fail, although it is worth a try. */
export const listWarnings = ({ card, memoryGb }: Computer): string[] => {
  const cardGb = (card?.memoryMb ?? 0) / MB_PER_GB;
  return [
    ...(cardGb < CARD_MEMORY_GB.tested
      ? [`The graphics card has ${shown(cardGb)} of memory. Only 8 GB and more is tested`]
      : []),
    ...(memoryGb < MEMORY_GB.tested
      ? [`This computer has ${shown(memoryGb)} of memory (RAM). Only 64 GB is tested`]
      : []),
  ];
};
