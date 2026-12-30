import { execFile } from "node:child_process";
import { promisify } from "node:util";

export interface GraphicsCard {
  driver: string;
  freeMemoryMb: number;
  /** How much of its full speed is in use, from 0 to 1. */
  load: number;
  memoryMb: number;
  name: string;
  /** In degrees Celsius. */
  temperature: number;
}

const FIELDS = [
  "driver_version",
  "memory.free",
  "utilization.gpu",
  "clocks.gr",
  "clocks.max.gr",
  "memory.total",
  "temperature.gpu",
  "name",
];
const TIMEOUT_MS = 10_000;

const run = promisify(execFile);

/** A laptop does not report every value, and shows a word in its place. */
const numberOf = (value = ""): number => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

/**
 * Reads the first card. The use that the driver reports is a share of the speed of that moment, so
 * a resting card, which runs slowly, would look busy.
 */
export const parseCard = (text: string): GraphicsCard | undefined => {
  const [line = ""] = text.trim().split("\n");
  const [driver, free, use, clock, fullClock, total, temperature, name] = line
    .split(",")
    .map((value) => value.trim());
  if (!driver || !name) {
    return undefined;
  }
  const speed = numberOf(fullClock) > 0 ? numberOf(clock) / numberOf(fullClock) : 1;
  return {
    driver,
    freeMemoryMb: numberOf(free),
    load: (numberOf(use) / 100) * speed,
    memoryMb: numberOf(total),
    name,
    temperature: numberOf(temperature),
  };
};

/** Undefined without an NVIDIA card, whose driver brings the program that is asked here. */
export const readCard = async (): Promise<GraphicsCard | undefined> => {
  try {
    const { stdout } = await run(
      "nvidia-smi",
      [`--query-gpu=${FIELDS.join(",")}`, "--format=csv,noheader,nounits"],
      { timeout: TIMEOUT_MS, windowsHide: true },
    );
    return parseCard(stdout);
  } catch {
    return undefined;
  }
};
