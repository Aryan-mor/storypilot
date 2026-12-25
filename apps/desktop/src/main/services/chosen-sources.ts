import { createAnswerSource } from "@packages/core/chat/answer-source";
import type { ChatSource } from "@packages/core/chat/chat-source";
import type { PictureSource } from "@packages/core/pictures/picture-source";
import { createRequestSource } from "@packages/core/pictures/request-source";
import { makePicture } from "@packages/services/make-picture";
import type { InstalledPlugin } from "@packages/services/plugin-manifest";
import type { Program } from "@packages/services/run-command";
import {
  FLOW_SERVICE,
  GEMINI_SERVICE,
  pluginServiceId,
  type PluginWork,
} from "@packages/services/service-types";
import type { Choice, Performer, ServiceStore } from "@packages/services/settings";
import { writeAnswer } from "@packages/services/write-answer";

interface ChosenSourceTools {
  flow: PictureSource;
  gemini: ChatSource;
  plugins: () => readonly InstalledPlugin[];
  /** Aborted when the app quits, so that no program that it started goes on. */
  quit: AbortSignal;
  read: () => ServiceStore;
  /** What runs the script of a plugin. */
  runtime: Pick<Program, "env" | "file">;
}

/** A choice without its service starts nothing, and never uses another one instead. */
const missing = (problem: string) => ({ start: () => ({ ok: false as const, problem }) });

/** Who does each work, as chosen at the time of asking. */
export const createChosenSources = (tools: ChosenSourceTools) => {
  const { flow, gemini, plugins, quit, read, runtime } = tools;

  const performerOf = ({ serviceId }: Choice, work: PluginWork): Performer | undefined => {
    const service = read().services.find(({ id }) => id === serviceId);
    if (service) {
      return service;
    }
    const plugin = plugins().find(
      ({ id, makes }) => pluginServiceId(id) === serviceId && makes.includes(work),
    );
    return plugin && { program: { ...runtime, args: [plugin.main] }, type: "plugin" };
  };

  return {
    chat: (): ChatSource => {
      const choice = read().choices.chat;
      if (!choice || choice.serviceId === GEMINI_SERVICE) {
        return gemini;
      }
      const service = performerOf(choice, "chat");
      if (!service) {
        return missing("Choose who writes the scripts under Connections.");
      }
      return createAnswerSource((task, signal) =>
        writeAnswer(service, choice.modelId, task, AbortSignal.any([signal, quit])),
      );
    },
    picture: (): PictureSource => {
      const choice = read().choices.picture;
      if (!choice || choice.serviceId === FLOW_SERVICE) {
        return flow;
      }
      const service = performerOf(choice, "picture");
      if (!service) {
        return missing("Choose who makes the pictures under Connections.");
      }
      return createRequestSource((task, signal) =>
        makePicture(service, choice.modelId, task, AbortSignal.any([signal, quit])),
      );
    },
  };
};
