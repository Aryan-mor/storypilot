import { describe, expect, it } from "vitest";
import { chatReportSchema, splitAnswer } from "./chat";
import { MAX_MESSAGE_BYTES } from "./limits";

const ID = "3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41";

describe("splitAnswer", () => {
  it("keeps a long Persian answer whole, in parts that fit in one message", () => {
    const answer = 'خط اول "گفت"\n😀'.repeat(4000);
    const messages = splitAnswer(answer).map((part) =>
      JSON.stringify({ ...part, id: ID, type: "chatAnswerPart" }),
    );
    expect(Math.max(...messages.map((message) => Buffer.byteLength(message)))).toBeLessThan(
      MAX_MESSAGE_BYTES,
    );
    const parts = messages.map((message) => chatReportSchema.parse(JSON.parse(message)));
    expect(parts.map((part) => (part.type === "chatAnswerPart" ? part.text : "")).join("")).toBe(
      answer,
    );
    expect(parts.filter((part) => part.type === "chatAnswerPart" && part.isLast)).toHaveLength(1);
    expect(parts.at(-1)).toMatchObject({ isLast: true });
  });
});
