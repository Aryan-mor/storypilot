import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { APP_HOST } from "@packages/protocol/address";
import { MAX_FILE_BYTES, MAX_REFERENCES } from "@packages/protocol/limits";
import type { JobDoor } from "../extension-link/chrome-jobs";
import { portProblem } from "../port-problem";
import { createActivity, type ApiActivity } from "./activity";
import { ApiError, toApiError } from "./api-error";
import { planChatCompletion } from "./chat/chat-completions";
import { createConversation, readConversation } from "./chat/conversation-routes";
import { createConversationBook, type ConversationStore } from "./chat/conversations";
import { CHAT_MODEL } from "./chat/request-parts";
import { planResponse } from "./chat/responses";
import { checkCaller, readBody, sendError, sendJson } from "./http";
import { createKeptRuns } from "./kept-runs";
import { planPicture } from "./pictures/ask-flow";
import { rememberFlowProject, type FlowProjectStore } from "./pictures/flow-project";
import { IMAGE_MODEL, readEdit, readGeneration } from "./pictures/picture-request";
import type { Plan } from "./run";
import { openStream } from "./sse";

const CONVERSATION_PATH = /^\/v1\/conversations\/([\w-]+)$/;
/** A chat request carries the whole history, so this is far above one message. */
const MAX_BODY_BYTES = 4 * 1024 * 1024;
/** All reference pictures as base64, which is a third longer than their bytes. */
const MAX_PICTURE_BODY_BYTES =
  Math.ceil((MAX_REFERENCES * MAX_FILE_BYTES * 4) / 3) + MAX_BODY_BYTES;

const toModel = (id: string, ownedBy: string): object => ({
  created: 0,
  id,
  object: "model",
  ownedBy,
});
const MODELS = {
  data: [toModel(CHAT_MODEL, "gemini"), toModel(IMAGE_MODEL, "flow")],
  object: "list",
};

export interface ApiDoor {
  activity: () => ApiActivity;
  /** Also stops every request that still runs or waits. */
  close: () => Promise<void>;
  port: number;
  /** Stops the request that runs now. */
  stop: () => void;
}

export interface ApiOptions {
  conversations?: ConversationStore | undefined;
  /** Where the Flow project of the API is kept. */
  flowProject?: FlowProjectStore | undefined;
  /** The program that listens. It is named when the port is taken. */
  hostName: string;
  /** The side of the line for requests of programs. */
  jobs: JobDoor;
  /** Runs when a request starts, goes on or ends. */
  onActivity?: (() => void) | undefined;
  port: number;
  token: string;
}

/**
 * Serves an OpenAI-style API to programs on this computer that have the key. Rejects when the port
 * is taken.
 */
export const serveApi = ({
  conversations,
  flowProject,
  hostName,
  jobs,
  onActivity,
  port,
  token,
}: ApiOptions): Promise<ApiDoor> => {
  const book = createConversationBook(conversations);
  const project = rememberFlowProject(flowProject);
  const attach = createKeptRuns();
  const activity = createActivity(onActivity);
  let isClosing = false;

  const answer = (response: ServerResponse, key: string, { start, streamError }: Plan): void => {
    // The caller can have left while the request was read.
    if (response.destroyed) {
      return;
    }
    if (isClosing) {
      throw new ApiError("request_stopped", "The API was turned off.");
    }
    const { delivered, left, run } = attach(key, () => activity.track(start(activity.changed)));
    response.once("finish", delivered);
    response.once("close", () => {
      if (!response.writableFinished) {
        left();
      }
    });
    const write = streamError ? openStream(response) : undefined;
    void run.outcome.then((outcome) => {
      if (response.destroyed) {
        return;
      }
      if (write && streamError) {
        write(outcome.ok ? outcome.reply.events : [streamError(outcome.error)]);
      } else if (outcome.ok) {
        sendJson(response, 200, outcome.reply.body);
      } else {
        sendError(response, outcome.error);
      }
    });
  };

  const route = async (
    request: IncomingMessage,
    response: ServerResponse,
    listening: number,
  ): Promise<void> => {
    checkCaller(request, listening, token);
    const { pathname } = new URL(request.url ?? "/", `http://${APP_HOST}`);
    const isPicture = pathname.startsWith("/v1/images/");
    const bytes = await readBody(request, isPicture ? MAX_PICTURE_BODY_BYTES : MAX_BODY_BYTES);
    const body = (): string => bytes.toString("utf8");
    const run = (plan: Plan): void => {
      const hash = createHash("sha256")
        .update(plan.content ?? bytes)
        .digest("hex");
      answer(response, `${pathname}\n${hash}`, plan);
    };
    const conversationId = CONVERSATION_PATH.exec(pathname)?.[1];

    switch (`${request.method} ${pathname}`) {
      case "GET /v1/models": {
        sendJson(response, 200, MODELS);
        return;
      }
      case "POST /v1/chat/completions": {
        run(planChatCompletion(jobs, book, body()));
        return;
      }
      case "POST /v1/responses": {
        run(planResponse(jobs, book, body()));
        return;
      }
      case "POST /v1/images/generations": {
        run(planPicture(jobs, project, readGeneration(body())));
        return;
      }
      case "POST /v1/images/edits": {
        const task = await readEdit(bytes, request.headers["content-type"] ?? "");
        run(planPicture(jobs, project, task));
        return;
      }
      case "POST /v1/conversations": {
        sendJson(response, 200, createConversation(book, body()));
        return;
      }
      default: {
        if (request.method === "GET" && conversationId !== undefined) {
          sendJson(response, 200, readConversation(book, conversationId));
          return;
        }
        throw new ApiError("not_found", "There is no such address.");
      }
    }
  };

  const server = createServer((request, response) => {
    const address = server.address();
    const listening = typeof address === "object" && address ? address.port : port;
    route(request, response, listening).catch((error: unknown) => {
      if (!response.headersSent) {
        sendError(response, toApiError(error));
      }
    });
  });

  const close = async (): Promise<void> => {
    isClosing = true;
    const closed = new Promise((resolve) => server.close(resolve));
    activity.stopAll();
    // So that the callers that wait get the error before their connections close.
    await new Promise((resolve) => setImmediate(resolve));
    server.closeAllConnections();
    await closed;
  };

  return new Promise((resolve, reject) => {
    server.once("error", (error) => {
      reject(portProblem(error, port, hostName));
    });
    server.listen(port, APP_HOST, () => {
      const address = server.address();
      resolve({
        activity: activity.read,
        close,
        port: typeof address === "object" && address ? address.port : port,
        stop: activity.stop,
      });
    });
  });
};
