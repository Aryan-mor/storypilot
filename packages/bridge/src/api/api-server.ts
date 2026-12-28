import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { APP_HOST } from "@packages/protocol/address";
import type { JobDoor } from "../extension-link/chrome-jobs";
import { portProblem } from "../port-problem";
import { ApiError, toApiError } from "./api-error";
import { planChatCompletion } from "./chat/chat-completions";
import { createConversation, readConversation } from "./chat/conversation-routes";
import { createConversationBook, type ConversationStore } from "./chat/conversations";
import { createKeptRuns } from "./chat/kept-runs";
import type { MessagePlan } from "./chat/message-plan";
import { CHAT_MODEL } from "./chat/request-parts";
import { planResponse } from "./chat/responses";
import { checkCaller, readBody, sendError, sendJson } from "./http";
import { openStream } from "./sse";

const CONVERSATION_PATH = /^\/v1\/conversations\/([\w-]+)$/;
const MODELS = {
  data: [{ created: 0, id: CHAT_MODEL, object: "model", ownedBy: "gemini" }],
  object: "list",
};

export interface ApiDoor {
  close: () => Promise<void>;
  port: number;
}

export interface ApiOptions {
  conversations?: ConversationStore | undefined;
  /** The program that listens. It is named when the port is taken. */
  hostName: string;
  /** The side of the line for requests of programs. */
  jobs: JobDoor;
  port: number;
  token: string;
}

/**
 * Serves an OpenAI-style API to programs on this computer that have the key. Rejects when the port
 * is taken.
 */
export const serveApi = ({
  conversations,
  hostName,
  jobs,
  port,
  token,
}: ApiOptions): Promise<ApiDoor> => {
  const book = createConversationBook(conversations);
  const attach = createKeptRuns();

  const answer = (
    response: ServerResponse,
    key: string,
    { errorEvent, isStream, start }: MessagePlan,
  ): void => {
    // The caller can have left while the request was read.
    if (response.destroyed) {
      return;
    }
    const { delivered, left, run } = attach(key, start);
    response.once("finish", delivered);
    response.once("close", () => {
      if (!response.writableFinished) {
        left();
      }
    });
    const write = isStream ? openStream(response) : undefined;
    void run.outcome.then((outcome) => {
      if (response.destroyed) {
        return;
      }
      if (write) {
        write(outcome.ok ? outcome.reply.events : [errorEvent(outcome.error)]);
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
    const body = await readBody(request);
    const key = `${pathname}\n${createHash("sha256").update(body).digest("hex")}`;
    const conversationId = CONVERSATION_PATH.exec(pathname)?.[1];

    switch (`${request.method} ${pathname}`) {
      case "GET /v1/models": {
        sendJson(response, 200, MODELS);
        return;
      }
      case "POST /v1/chat/completions": {
        answer(response, key, planChatCompletion(jobs, book, body));
        return;
      }
      case "POST /v1/responses": {
        answer(response, key, planResponse(jobs, book, body));
        return;
      }
      case "POST /v1/conversations": {
        sendJson(response, 200, createConversation(book, body));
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
    const closed = new Promise((resolve) => server.close(resolve));
    server.closeAllConnections();
    await closed;
  };

  return new Promise((resolve, reject) => {
    server.once("error", (error) => {
      reject(portProblem(error, port, hostName));
    });
    server.listen(port, APP_HOST, () => {
      const address = server.address();
      resolve({ close, port: typeof address === "object" && address ? address.port : port });
    });
  });
};
