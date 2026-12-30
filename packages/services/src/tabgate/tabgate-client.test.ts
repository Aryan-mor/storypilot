import { once } from "node:events";
import { createServer, type Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { STAND_IN_APP_ID, STAND_IN_KEY, startStandIn, type StandIn } from "./stand-in";
import { createTabgateClient } from "./tabgate-client";

let standIn: StandIn;

const client = (key: string = STAND_IN_KEY) =>
  createTabgateClient({ address: standIn.address, key });

const lastCall = () => standIn.calls.at(-1);

const addressOf = (server: Server): string => {
  const bound = server.address();
  const port = typeof bound === "object" && bound ? bound.port : 0;
  return `http://127.0.0.1:${String(port)}`;
};

beforeEach(async () => {
  standIn = await startStandIn();
});

afterEach(() => standIn.close());

describe("the tabgate client", () => {
  it("asks hello without the key", async () => {
    await expect(client().hello()).resolves.toMatchObject({ apiVersion: 1, name: "tabgate" });
    expect(lastCall()?.headers.authorization).toBeUndefined();
  });

  it("accepts a server that knows the key, without sending it", async () => {
    await client().prove(STAND_IN_APP_ID);
    expect(lastCall()?.headers.authorization).toBeUndefined();
    expect(lastCall()?.body).not.toContain(STAND_IN_KEY);
  });

  it("refuses a server that does not know the key", async () => {
    standIn.serverKey = "another";
    await expect(client().prove(STAND_IN_APP_ID)).rejects.toMatchObject({ code: "wrong_proof" });
  });

  it("collects the key only after the person allowed", async () => {
    const tabgate = createTabgateClient({ address: standIn.address });
    const { code, id, verifier } = await tabgate.connect("StoryPilot");
    expect(code).toBe("K7QM");
    expect(standIn.calls[0]?.body).not.toContain(verifier);
    // A warning stays the person's to lift, in tabgate.
    expect(standIn.calls[0]?.body).not.toContain("permissions");
    await expect(tabgate.redeem(id, verifier)).resolves.toBeUndefined();
    standIn.answerConnect(true);
    await expect(tabgate.redeem(id, verifier)).resolves.toEqual({
      appId: STAND_IN_APP_ID,
      key: STAND_IN_KEY,
      permissions: [],
    });
  });

  it("says when the person said no", async () => {
    const tabgate = createTabgateClient({ address: standIn.address });
    const { id, verifier } = await tabgate.connect("StoryPilot");
    standIn.answerConnect(false);
    await expect(tabgate.redeem(id, verifier)).rejects.toMatchObject({ code: "connect_denied" });
  });

  it("reads the status, and passes on a wrong key", async () => {
    await expect(client().status()).resolves.toMatchObject({ chrome: "connected" });
    await expect(client("wrong").status()).rejects.toMatchObject({ code: "invalid_api_key" });
  });

  it("removes its connection", async () => {
    await client().disconnect();
    expect(lastCall()).toMatchObject({ method: "DELETE", path: "/tabgate/v1/connection" });
  });

  it("names a project and sends its saved path", async () => {
    const saved = client().putProject("storypilot-story-1", "/project/abc");
    await expect(saved).resolves.toBe("/project/abc");
    expect(lastCall()).toMatchObject({
      body: '{"flow_project":"/project/abc"}',
      method: "PUT",
      path: "/tabgate/v1/projects/storypilot-story-1",
    });
  });

  it("says when nothing answers", async () => {
    const { address } = standIn;
    await standIn.close();
    const hello = createTabgateClient({ address }).hello();
    await expect(hello).rejects.toMatchObject({ code: "unreachable" });
  });

  it("tells another program apart", async () => {
    const other = createServer((_request, response) => {
      response.end("<html>");
    }).listen(0, "127.0.0.1");
    await once(other, "listening");
    const hello = createTabgateClient({ address: addressOf(other) }).hello();
    await expect(hello).rejects.toMatchObject({ code: "bad_response" });
    other.closeAllConnections();
    other.close();
  });
});
