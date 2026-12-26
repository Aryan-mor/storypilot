import { describe, expect, it } from "vitest";
import { assColor, wrapText } from "./ass";
import { cardDocument } from "./card";
import { cardNarration } from "./card-words";
import type { Card } from "./reel";

const card: Card = {
  options: [
    { action: "like", text: "نامه رو بخونه." },
    { action: "comment", text: "نامه رو {پاره} کنه" },
  ],
  question: "مینا چی کار کنه؟",
};

describe("the vote card", () => {
  it("tells the viewer how to vote for each option", () => {
    expect(cardNarration(card, "fa")).toBe(
      "مینا چی کار کنه؟ برای گزینه‌ی اول لایک کن: نامه رو بخونه. برای گزینه‌ی دوم عدد ۲ رو کامنت بذار: نامه رو {پاره} کنه.",
    );
  });

  it("draws the question and four parts for each option", () => {
    const events = cardDocument(card, "fa", { end: 65.5, start: 60 })
      .split("\n")
      .filter((line) => line.startsWith("Dialogue:"));
    expect(events).toHaveLength(9);
    expect(events[0]).toContain("0:01:00.00,0:01:05.50,Card");
    expect(events[7]).toContain("کامنت کن ۲");
    expect(events[8]).toContain("(پاره)");
  });
});

describe("a long vote card", () => {
  const long = "a letter that came late ".repeat(6).trim();

  it("gets smaller text, so that every line stays in its box", () => {
    const options = (["like", "comment", "share"] as const).map((action) => ({
      action,
      text: long.slice(0, 80),
    }));
    const events = cardDocument({ options, question: long }, "en", { end: 5, start: 0 })
      .split("\n")
      .filter((line) => line.startsWith("Dialogue:"));
    const linesAndSize = (event = "") => {
      const [, size = "0", wrapped = ""] = /\\fs(\d+)\}([^{]*)$/.exec(event) ?? [];
      return Number(size) * wrapped.split(String.raw`\N`).length;
    };
    expect(linesAndSize(events[0])).toBeLessThanOrEqual(300);
    expect(linesAndSize(events[4])).toBeLessThanOrEqual(170);
  });
});

describe("ASS text", () => {
  it("writes colors with blue first", () => {
    expect(assColor("#FF4D6D")).toBe("&H006D4DFF");
  });

  it("wraps long texts and never breaks a word", () => {
    expect(wrapText("one two three", 7)).toBe(String.raw`one two\Nthree`);
    expect(wrapText("a letter that came late", 20)).toBe(String.raw`a letter that\Ncame late`);
    expect(wrapText("extraordinary", 5)).toBe("extraordinary");
  });
});
