import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  connectSchema,
  disconnectSchema,
  helloSchema,
  projectSchema,
  proofSchema,
  redeemSchema,
  statusSchema,
  type TabgateHello,
  type TabgateStatus,
} from "./schemas";
import { TabgateError } from "./tabgate-error";
import { askTabgate, type TabgateConnection } from "./tabgate-http";
import { toWireJson } from "./wire";

const HELLO_TIMEOUT_MS = 1500;
const SECRET_BYTES = 32;
const API = "/tabgate/v1";

export interface ConnectionRequest {
  /** Shown to the person, who compares it with the one in tabgate. */
  code: string;
  /** In seconds. */
  expiresAt: number;
  id: string;
  /** Only this app knows it. It collects the key with it. */
  verifier: string;
}

export interface GrantedKey {
  appId: string;
  key: string;
  permissions: readonly string[];
}

const randomHex = (): string => randomBytes(SECRET_BYTES).toString("hex");

const isProofOf = (key: string, nonce: string, proof: string): boolean => {
  const expected = createHmac("sha256", key).update(`tabgate-server\n${nonce}`).digest();
  const given = Buffer.from(proof, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
};

/** tabgate's own routes. Those that need no key never send one. */
export const createTabgateClient = (connection: TabgateConnection) => {
  const open: TabgateConnection = { address: connection.address };

  return {
    connect: async (name: string): Promise<ConnectionRequest> => {
      const verifier = randomHex();
      const challenge = createHash("sha256").update(verifier).digest("hex");
      // No permission: a Google warning is lifted only on tabgate's own page.
      const body = toWireJson({ challenge, name });
      const call = { body, method: "POST", path: `${API}/connect` } as const;
      const { code, expiresAt, id } = await askTabgate(open, call, connectSchema);
      return { code, expiresAt, id, verifier };
    },
    disconnect: async (): Promise<void> => {
      const call = { method: "DELETE", path: `${API}/connection` } as const;
      await askTabgate(connection, call, disconnectSchema);
    },
    hello: (signal?: AbortSignal): Promise<TabgateHello> => {
      const path = `${API}/hello`;
      const call = { method: "GET", path, signal, timeoutMs: HELLO_TIMEOUT_MS } as const;
      return askTabgate(open, call, helloSchema);
    },
    /** Throws unless the server knows the key, so that no other program collects it. */
    prove: async (appId: string): Promise<void> => {
      const { key } = connection;
      const nonce = randomHex();
      const body = toWireJson({ appId, nonce });
      const call = { body, method: "POST", path: `${API}/prove` } as const;
      const { proof } = await askTabgate(open, call, proofSchema);
      if (key === undefined || !isProofOf(key, nonce, proof)) {
        throw new TabgateError("wrong_proof", "Another program answers at tabgate's address.");
      }
    },
    /** Creates the named project when it is unknown. Without a path, tabgate keeps what it has. */
    putProject: async (name: string, flowProject: string | null): Promise<string | null> => {
      const body = toWireJson({ flowProject });
      const path = `${API}/projects/${encodeURIComponent(name)}`;
      const call = { body, method: "PUT", path } as const;
      return (await askTabgate(connection, call, projectSchema)).flowProject;
    },
    /** Undefined while the person has not answered. */
    redeem: async (id: string, verifier: string): Promise<GrantedKey | undefined> => {
      const body = toWireJson({ verifier });
      const path = `${API}/connect/${encodeURIComponent(id)}/redeem`;
      const reply = await askTabgate(open, { body, method: "POST", path }, redeemSchema);
      return "key" in reply
        ? { appId: reply.appId, key: reply.key, permissions: reply.permissions }
        : undefined;
    },
    status: (): Promise<TabgateStatus> =>
      askTabgate(connection, { method: "GET", path: `${API}/status` }, statusSchema),
  };
};
export type TabgateClient = ReturnType<typeof createTabgateClient>;
