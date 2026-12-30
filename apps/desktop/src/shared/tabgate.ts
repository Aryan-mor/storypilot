import { z } from "zod";
import type { Problem } from "@packages/core/problem";
import { apiKeySchema, baseUrlSchema } from "@packages/services/fields";
import type { TabgateSite } from "@packages/services/tabgate/schemas";

const MAX_KEY_LENGTH = 500;
const MAX_MODEL_LENGTH = 200;

/** An empty field means tabgate's own name. */
const modelName = z
  .string()
  .trim()
  .max(MAX_MODEL_LENGTH, "This model name is too long")
  .transform((name) => (name === "" ? undefined : name));

/** What "Enter address and key" sends. */
export const tabgateInputSchema = z.object({
  address: baseUrlSchema,
  chatModel: modelName,
  key: apiKeySchema.max(MAX_KEY_LENGTH, "This key is too long"),
  pictureModel: modelName,
});
export type TabgateInput = z.input<typeof tabgateInputSchema>;

/** The main process knows the addresses, so the UI never names one. */
export const TABGATE_OPEN_TARGETS = ["start", "open", "download"] as const;
export type TabgateOpenTarget = (typeof TABGATE_OPEN_TARGETS)[number];

export interface TabgateWarning {
  message: string;
  site: TabgateSite;
}

export type TabgateSituation =
  | {
      state:
        | "chromeNotPaired"
        | "chromeOffline"
        | "notInstalled"
        | "notRunning"
        | "otherProgram"
        | "ready"
        | "removed"
        | "tooOld";
    }
  /** `problem` says why the last try to connect failed, and is empty otherwise. */
  | { problem: string; state: "notConnected" }
  /** The code that tabgate must show too. */
  | { code: string; state: "waiting" }
  | { state: "warning"; warnings: TabgateWarning[] };

/** `hasConnection` says that a key is saved, whether tabgate answers or not. */
export type TabgateState = TabgateSituation & { hasConnection: boolean };

export type TabgateResult = Problem | { ok: true };

/**
 * Not commands, because connecting opens the user's Google account to the app. Nothing here lifts
 * a warning: only the person does, on tabgate's own page.
 */
export interface TabgateApi {
  cancelConnect: () => Promise<void>;
  connect: () => Promise<TabgateResult>;
  disconnect: () => Promise<TabgateResult>;
  /** Returns a function that stops listening. */
  onState: (onChange: (state: TabgateState) => void) => () => void;
  open: (target: TabgateOpenTarget) => Promise<TabgateResult>;
  /** Asks tabgate how things are now. */
  read: () => Promise<TabgateState>;
  save: (input: TabgateInput) => Promise<TabgateResult>;
  /** True once, when the user should hear that Gemini and Flow moved to tabgate. */
  takeNotice: () => Promise<boolean>;
}
