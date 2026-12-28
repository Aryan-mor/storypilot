import {
  localhostHostValidation,
  originValidation,
  toNodeHandler,
} from "@modelcontextprotocol/node";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { portProblem } from "@packages/bridge/port-problem";
import { isAuthorized } from "@packages/bridge/token";
import { APP_HOST } from "@packages/protocol/address";
import { MCP_PATH } from "./address";
import { createToolServer, type ToolServerOptions } from "./tool-server";

const MAX_BODY_BYTES = 1024 * 1024;

export interface McpDoor {
  close: () => Promise<void>;
  port: number;
}

interface ServeOptions extends ToolServerOptions {
  port: number;
  token: string;
}

// Agents send no `Origin`. Only a website in a browser does, and none may reach the app.
const isOriginAllowed = originValidation([]);
const isHostAllowed = localhostHostValidation();

const refuse = (response: ServerResponse, status: number): void => {
  response.writeHead(status, status === 401 ? { "WWW-Authenticate": "Bearer" } : {}).end();
};

/** Serves the tools to agents on this computer that know the token. Rejects when the port is taken. */
export const serveMcp = ({ port, token, ...options }: ServeOptions): Promise<McpDoor> => {
  const handler = createMcpHandler(() => createToolServer(options), {
    maxRequestBodySize: MAX_BODY_BYTES,
  });
  const answer = toNodeHandler(handler);

  const onRequest = (request: IncomingMessage, response: ServerResponse): void => {
    if (!isHostAllowed(request, response) || !isOriginAllowed(request, response)) {
      return;
    }
    if (!isAuthorized(request.headers.authorization, token)) {
      refuse(response, 401);
      return;
    }
    if (request.url !== MCP_PATH) {
      refuse(response, 404);
      return;
    }
    void answer(request, response);
  };
  const server = createServer(onRequest);

  const close = async (): Promise<void> => {
    const closed = new Promise((resolve) => server.close(resolve));
    server.closeAllConnections();
    await Promise.all([closed, handler.close()]);
  };

  return new Promise((resolve, reject) => {
    server.once("error", (error) => {
      reject(portProblem(error, port, "StoryPilot"));
    });
    server.listen(port, APP_HOST, () => {
      const address = server.address();
      resolve({ close, port: typeof address === "object" && address ? address.port : port });
    });
  });
};
