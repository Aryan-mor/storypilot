import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeTabgatePicture, type TabgatePictureJob } from "./make-picture";
import { RESTARTED } from "./run-request";
import { STAND_IN_KEY, startStandIn, type StandIn } from "./stand-in";
import { writeTabgateAnswer } from "./write-answer";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const RESULT = { data: [{ b64Json: Buffer.from(PNG).toString("base64") }] };
const JOB: TabgatePictureJob = {
  references: [],
  request: { prompt: "A red boat", shape: "9:16", size: "2k" },
};

let standIn: StandIn;

const hooks = (signal = new AbortController().signal) => ({
  onFlowProject: vi.fn(),
  onStep: vi.fn(),
  retryMs: 1,
  signal,
});

const draw = (job = JOB, using = hooks(), key = STAND_IN_KEY) =>
  makeTabgatePicture({ address: standIn.address, key }, job, using);

const posts = () => standIn.calls.filter(({ path }) => path.startsWith("/v1/"));
const cancels = () => standIn.calls.filter(({ path }) => path.endsWith("/cancel"));
const idsOf = () => posts().map(({ headers }) => headers["x-tabgate-request-id"]);

beforeEach(async () => {
  standIn = await startStandIn();
});

afterEach(() => standIn.close());

describe("a picture through tabgate", () => {
  it("reports each step and the project, then returns the picture", async () => {
    standIn.jobs.push({
      flowProject: "/project/abc",
      result: RESULT,
      steps: ["in_line", "opening", "waiting_for_press", "making"],
    });
    const using = hooks();
    const job = { ...JOB, accounts: ["a@example.com", "b@example.com"], project: "story-1" };
    await expect(draw(job, using)).resolves.toEqual({ bytes: PNG, mediaType: "image/png" });
    expect(using.onStep.mock.calls.flat()).toEqual(["opening", "waitingForPress", "making"]);
    expect(using.onFlowProject).toHaveBeenCalledExactlyOnceWith("/project/abc");
    const [post] = posts();
    expect(post?.path).toBe("/v1/images/generations");
    expect(post?.headers).toMatchObject({
      prefer: "respond-async",
      "x-tabgate-accounts": "a@example.com, b@example.com",
      "x-tabgate-project": "story-1",
    });
    expect(JSON.parse(post?.body ?? "")).toEqual({
      model: "flow-image",
      prompt: "A red boat",
      size: "1152x2048",
    });
  });

  it("sends the references as data addresses, without extras that are not asked for", async () => {
    standIn.jobs.push({ result: RESULT });
    await draw({ ...JOB, references: [{ bytes: PNG, mediaType: "image/png" }] });
    const [post] = posts();
    expect(post?.path).toBe("/v1/images/edits");
    expect(post?.body).toContain('"image_url":"data:image/png;base64,');
    expect(post?.headers["x-tabgate-accounts"]).toBeUndefined();
    expect(post?.headers["x-tabgate-project"]).toBeUndefined();
  });

  it("reports the project also when the picture fails, and marks a warning", async () => {
    const error = { code: "site_warning", message: "Unusual activity" };
    standIn.jobs.push({ error, flowProject: "/project/abc", steps: ["opening"] });
    const using = hooks();
    await expect(draw(JOB, using)).rejects.toMatchObject({ ...error, isWarning: true });
    expect(using.onFlowProject).toHaveBeenCalledWith("/project/abc");
    expect(posts()).toHaveLength(1);
  });

  it("does not repeat what tabgate refused", async () => {
    const refused = draw(JOB, hooks(), "wrong");
    await expect(refused).rejects.toMatchObject({ code: "invalid_api_key" });
    expect(posts()).toHaveLength(1);
  });

  it("does not send again when tabgate has the request", async () => {
    standIn.jobs.push({ result: RESULT });
    standIn.lostPosts.push("kept");
    await draw();
    expect(posts()).toHaveLength(1);
  });

  it("sends once more, with the same id, when tabgate does not know it", async () => {
    standIn.jobs.push({ result: RESULT });
    standIn.lostPosts.push("lost");
    await draw();
    const [first, second] = idsOf();
    expect(posts()).toHaveLength(2);
    expect(second).toBe(first);
  });

  it("gives up after the second try", async () => {
    standIn.lostPosts.push("lost", "lost", "lost");
    await expect(draw()).rejects.toMatchObject({ code: "unreachable" });
    expect(posts()).toHaveLength(2);
  });

  it("fails after a restart, and sends nothing again", async () => {
    standIn.jobs.push({ isEndless: true, steps: ["making"] });
    const using = hooks();
    using.onStep.mockImplementation(() => {
      standIn.restart();
    });
    await expect(draw(JOB, using)).rejects.toThrow(RESTARTED);
    expect(posts()).toHaveLength(1);
  });

  it("cancels in tabgate on a stop", async () => {
    standIn.jobs.push({ isEndless: true, steps: ["making"] });
    const stop = new AbortController();
    const using = hooks(stop.signal);
    using.onStep.mockImplementation(() => {
      stop.abort();
    });
    await expect(draw(JOB, using)).rejects.toThrow("aborted");
    expect(cancels()).toHaveLength(1);
  });

  it("sends nothing when it was stopped before", async () => {
    await expect(draw(JOB, hooks(AbortSignal.abort()))).rejects.toThrow("aborted");
    expect(standIn.calls).toEqual([]);
  });

  it("fails when nothing listens", async () => {
    await standIn.close();
    await expect(draw()).rejects.toMatchObject({ code: "unreachable" });
  });
});

describe("an answer through tabgate", () => {
  const answer = (content: string) => ({ choices: [{ message: { content } }] });

  const write = async (chat: string | null) => {
    const using = { onGeminiChat: vi.fn(), onStep: vi.fn(), signal: new AbortController().signal };
    const connection = { address: standIn.address, key: STAND_IN_KEY };
    const text = await writeTabgateAnswer(connection, { chat, prompt: "Write" }, using);
    return { text, using };
  };

  it.each([
    [null, "new"],
    ["/app/old", "/app/old"],
  ])("names the chat %s and reports the one that was used", async (chat, header) => {
    standIn.jobs.push({
      geminiChat: "/app/abc",
      result: answer("Done"),
      steps: ["opening", "answering"],
    });
    const { text, using } = await write(chat);
    expect(text).toBe("Done");
    expect(using.onStep.mock.calls.flat()).toEqual(["opening", "answering"]);
    expect(using.onGeminiChat).toHaveBeenCalledExactlyOnceWith("/app/abc");
    expect(posts()[0]?.headers["x-tabgate-chat"]).toBe(header);
  });

  it("does not take an empty answer", async () => {
    standIn.jobs.push({ result: answer(" ") });
    await expect(write(null)).rejects.toThrow("The answer is empty");
  });
});
