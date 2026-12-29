import { createOpenAI } from "@ai-sdk/openai";
import { generateImage } from "ai";
import { APIError, toFile } from "openai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_PROMPT_LENGTH } from "@packages/protocol/limits";
import { fakePng, startFakeExtension, TOKEN, type FakeExtension } from "../fake-extension";

const model = "flow-image";
const red = fakePng(100, 100, 1);
const blue = fakePng(100, 100, 2);

let fake: FakeExtension;

beforeEach(async () => {
  fake = await startFakeExtension();
});

afterEach(() => fake.door.close());

const failureOf = async (promise: PromiseLike<unknown>): Promise<APIError> => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof APIError) {
      return error;
    }
    throw error;
  }
  throw new Error("It did not fail.");
};

const pictureCount = (count: number) =>
  vi.waitFor(() => {
    expect(fake.pictures).toHaveLength(count);
  });

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const generate = (prompt = "A red boat", options?: { maxRetries?: number; signal?: AbortSignal }) =>
  fake.client.images.generate({ model, prompt }, options);

const decoded = (text: string | undefined): number[] => [...Buffer.from(text ?? "", "base64")];

const upload = ({ bytes }: typeof red) => toFile(bytes, "picture", { type: "image/png" });

const edit = async (signal?: AbortSignal) =>
  fake.client.images.edit(
    { image: await Promise.all([upload(red), upload(blue)]), model, prompt: "Both" },
    { signal },
  );

const dataUrl = ({ bytes }: typeof red): string =>
  `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;

const requested = () => fake.pictures.map(({ order }) => order.request);

/** Sends a request and leaves once the extension got it and the server noticed. */
const leave = async (send: (signal: AbortSignal) => Promise<unknown>): Promise<void> => {
  const controller = new AbortController();
  const failed = expect(send(controller.signal)).rejects.toThrow();
  await pictureCount(1);
  await wait(50);
  controller.abort();
  await failed;
  await wait(100);
};

const makeFirst = (file = fakePng(768, 1376, 9)): void => {
  const [picture] = fake.pictures;
  if (picture) {
    fake.make(picture, file);
  }
};

describe("a picture from a prompt", () => {
  it("comes as base64 with its real size", async () => {
    const result = await fake.client.images.generate({
      model,
      prompt: "A red boat",
      size: "1024x1536",
    });
    expect(decoded(result.data?.[0]?.b64_json)).toEqual([...fakePng(768, 1376, 1).bytes]);
    expect([result.size, result.output_format]).toEqual(["768x1376", "png"]);
    expect(requested()).toEqual([{ prompt: "A red boat", shape: "9:16", size: "1k" }]);
  });

  it("takes the nearest shape and size that Flow has", async () => {
    const wanted = [
      { quality: undefined, size: undefined },
      { quality: undefined, size: "1536x1024" as const },
      { quality: "high" as const, size: "1024x1024" as const },
      { quality: undefined, size: "2048x1152" },
    ];
    for (const { quality, size } of wanted) {
      await fake.client.images.generate({ model, prompt: "A boat", quality, size });
    }
    expect(requested().map(({ shape, size }) => `${shape} ${size}`)).toEqual([
      "1:1 1k",
      "16:9 1k",
      "1:1 2k",
      "16:9 2k",
    ]);
  });

  it("makes one Flow project, also for two first requests at once", async () => {
    await Promise.all([generate("One"), generate("Two")]);
    await generate("Three");
    expect(fake.pictures.map(({ order }) => order.flowProject)).toEqual([
      "new",
      "/project/made",
      "/project/made",
    ]);
  });
});

describe("a picture with reference pictures", () => {
  it("sends the pictures of a form along", async () => {
    await edit();
    const [picture] = fake.pictures;
    expect(picture?.references).toEqual([red, blue]);
    expect(picture?.order.request.prompt).toBe("Both");
  });

  it("takes them as data: addresses in JSON too", async () => {
    await fake.client.images.edit({
      // eslint-disable-next-line @typescript-eslint/naming-convention -- a field name of OpenAI
      images: [{ image_url: dataUrl(red) }],
      model,
      prompt: "This one",
    });
    expect(fake.pictures[0]?.references).toEqual([red]);
  });

  it("is made once when a caller that left sends the same form again", async () => {
    fake.pace = "preparing";
    await leave(edit);
    const again = edit();
    await wait(100);
    makeFirst();
    const result = await again;
    expect(decoded(result.data?.[0]?.b64_json)).toEqual([...fakePng(768, 1376, 9).bytes]);
    expect(fake.pictures).toHaveLength(1);
  });
});

describe("a caller that leaves before the button is pressed", () => {
  it.each(["opening", "pressing"] as const)("is cancelled while %s", async (pace) => {
    fake.pace = pace;
    await leave((signal) => generate("A boat", { signal }));
    expect(fake.stopped).toHaveLength(1);
    fake.pace = "answer";
    await generate("A boat");
    expect(fake.pictures).toHaveLength(2);
  });
});

describe("a kept picture that is cancelled after all", () => {
  it("is not given to the next request", async () => {
    fake.pace = "preparing";
    await leave((signal) => generate("A boat", { signal }));
    const controller = new AbortController();
    const failed = expect(generate("A boat", { signal: controller.signal })).rejects.toThrow();
    await wait(100);
    const id = fake.pictures[0]?.order.id ?? "";
    fake.extension.receive({ id, step: "waitingForPress", type: "pictureStep" });
    controller.abort();
    await failed;
    await wait(100);
    fake.pace = "answer";
    await generate("A boat");
    expect(fake.pictures).toHaveLength(2);
  });
});

describe("a picture that fails", () => {
  it("is not tried again, and a warning stops only Flow", async () => {
    fake.pace = "preparing";
    const failed = failureOf(generate());
    await pictureCount(1);
    const [picture] = fake.pictures;
    if (picture) {
      fake.failPicture(picture);
    }
    const error = await failed;
    expect([error.status, error.code]).toEqual([422, "page_failed"]);
    expect(fake.pictures).toHaveLength(1);

    const warned = failureOf(generate("Second"));
    await pictureCount(2);
    const waiting = failureOf(generate("Third", { maxRetries: 0 }));
    await wait(50);
    const [, second] = fake.pictures;
    if (second) {
      fake.failPicture(second, true);
    }
    expect((await warned).code).toBe("site_warning");
    expect((await waiting).code).toBe("site_warning");
    expect((await failureOf(generate())).code).toBe("site_warning");
    expect(fake.pictures).toHaveLength(2);

    fake.pace = "answer";
    const chat = await fake.client.chat.completions.create({
      messages: [{ content: "Hello", role: "user" }],
      model: "gemini-web",
    });
    expect(chat.choices[0]?.message.content).toBe("answer 1");
  });

  it("may be tried again while the extension is away", async () => {
    fake.extension.closed();
    const error = await failureOf(generate());
    expect([error.status, error.code]).toEqual([503, "extension_offline"]);
    expect(error.headers?.get("x-should-retry")).toBeNull();
  });

  it("refuses what it cannot do before anything starts", async () => {
    const image = await upload(red);
    const prompt = "A boat";
    const requests = [
      () => fake.client.images.generate({ model, n: 2, prompt }),
      // eslint-disable-next-line @typescript-eslint/naming-convention, @typescript-eslint/no-deprecated -- a field OpenAI still has
      () => fake.client.images.generate({ model, prompt, response_format: "url" }),
      () => fake.client.images.generate({ model: "gemini-web", prompt }),
      () => fake.client.images.generate({ model, prompt, size: "big" }),
      () => fake.client.images.generate({ model, prompt: "a".repeat(MAX_PROMPT_LENGTH + 1) }),
      () => fake.client.images.edit({ image, mask: image, model, prompt }),
      () =>
        fake.client.images.edit({ image: Array.from({ length: 6 }, () => image), model, prompt }),
      async () =>
        fake.client.images.edit({
          image: await toFile(Buffer.from("text"), "note.png", { type: "image/png" }),
          model,
          prompt,
        }),
      () => fake.client.images.edit({ images: [], model, prompt }),
      () =>
        fake.client.images.edit({
          // eslint-disable-next-line @typescript-eslint/naming-convention -- a field name of OpenAI
          images: [{ image_url: "https://example.com/a.png" }],
          model,
          prompt,
        }),
      // eslint-disable-next-line @typescript-eslint/naming-convention -- a field name of OpenAI
      () => fake.client.images.edit({ images: [{ file_id: "file_1" }], model, prompt }),
    ];
    const codes = [];
    for (const send of requests) {
      codes.push((await failureOf(send())).code);
    }
    expect(codes).toEqual([
      "unsupported_parameter",
      "unsupported_parameter",
      "model_not_found",
      "invalid_request",
      "invalid_request",
      "unsupported_parameter",
      "invalid_request",
      "invalid_request",
      "invalid_request",
      "unsupported_parameter",
      "unsupported_parameter",
    ]);
    expect(fake.pictures).toHaveLength(0);
  });
});

describe("the AI SDK", () => {
  const image = () => createOpenAI({ apiKey: TOKEN, baseURL: fake.url }).image(model);

  it("makes a picture with and without reference pictures", async () => {
    const plain = await generateImage({ model: image(), prompt: "A boat", size: "1024x1536" });
    const edited = await generateImage({
      model: image(),
      prompt: { images: [red.bytes, blue.bytes], text: "Both" },
    });
    expect([...plain.image.uint8Array]).toEqual([...fakePng(768, 1376, 1).bytes]);
    expect([...edited.image.uint8Array]).toEqual([...fakePng(768, 1376, 2).bytes]);
    expect(fake.pictures.map(({ references }) => references)).toEqual([[], [red, blue]]);
  });
});
