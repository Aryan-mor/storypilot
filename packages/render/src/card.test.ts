import { describe, expect, it } from "vitest";
import { assColor, wrapText } from "./ass";
import { cardDocument } from "./card";
import { cardNarration } from "./card-words";
import type { Card } from "./reel";

const card: Card = {
  options: [
    { action: "comment", text: "نامه رو بخونه." },
    { action: "comment", text: "نامه رو {پاره} کنه" },
  ],
  question: "مینا چی کار کنه؟",
};

describe("the vote card", () => {
  it("asks once for a numbered comment, in Persian", () => {
    expect(cardNarration(card, "fa")).toBe(
      "مینا چی کار کنه؟ با کامنت عدد گزینه رای بده. گزینه‌ی اول: نامه رو بخونه. گزینه‌ی دوم: نامه رو {پاره} کنه.",
    );
    expect(cardNarration(card, "fa")).not.toContain("لایک");
  });

  it("asks once for a numbered comment, in English", () => {
    const english: Card = {
      options: [
        { action: "comment", text: "Open it." },
        { action: "comment", text: "Burn it" },
      ],
      question: "What now?",
    };
    expect(cardNarration(english, "en")).toBe(
      "What now? Comment a number to vote. Option one: Open it. Option two: Burn it.",
    );
    expect(cardNarration(english, "en").toLowerCase()).not.toContain("like");
  });

  it("draws the question and four parts for each option", () => {
    const events = cardDocument(card, "fa", { end: 65.5, start: 60 })
      .split("\n")
      .filter((line) => line.startsWith("Dialogue:"));
    expect(events).toHaveLength(9);
    expect(events[0]).toContain("0:01:00.00,0:01:05.50,Card");
    expect(events[3]).toContain("کامنت کن ۱");
    expect(events[7]).toContain("کامنت کن ۲");
    expect(events[8]).toContain("(پاره)");
    expect(events.join("\n")).not.toContain("لایک");
  });
});

describe("a long vote card", () => {
  const long = "a letter that came late ".repeat(6).trim();

  it("gets smaller text, so that every line stays in its box", () => {
    const options = [0, 1, 2].map(() => ({
      action: "comment" as const,
      text: long.slice(0, 80),
    }));
    const events = cardDocument({ options, question: long }, "en", { end: 5, start: 0 })
      .split("\n")
      .filter((line) => line.startsWith("Dialogue:"));
    const linesAndSize = (event = "") => {
      const [, size = "0", wrapped = ""] = /\\fs(\d+)\}([^{]*)$/.exec(event) ?? [];
      return Number(size) * wrapped.split(String.raw`\N`).length;
    };
    expect(linesAndSize(events[0])).toBeLessThanOrEqual(320);
    expect(linesAndSize(events[4])).toBeLessThanOrEqual(190);
  });
});

describe("an end card", () => {
  it.each([
    ["en", "To be continued"],
    ["fa", "ادامه دارد"],
    ["de", "Fortsetzung folgt"],
    ["tr", "Devam edecek"],
    ["en", "The End"],
    ["fa", "پایان"],
    ["de", "Ende"],
    ["tr", "Son"],
  ] as const)("shows and speaks only %s %s", (language, title) => {
    const card = { title };
    expect(cardNarration(card, language)).toBe(title);
    const document = cardDocument(card, language, { end: 5, start: 0 });
    for (const word of title.split(" ")) {
      expect(document).toContain(word);
    }
    expect(document).toMatch(/\\bord\d+/);
    expect(document).toMatch(/\\shad\d+/);
    expect(document).not.toContain("Like");
    expect(document).not.toContain("Comment");
    expect(document).not.toContain("لایک");
    expect(document).not.toContain("کامنت");
    expect(document).not.toContain("{\\fs150}");
    expect(document).toMatch(/\\fs\d+/);
  });
});

describe("a continuation card", () => {
  it.each([
    ["en", "To be continued", "Follow so you don't miss the next episode."],
    ["fa", "ادامه دارد", "فالو کن تا قسمت بعد رو از دست ندی."],
  ] as const)("shows the title and the follow invite in %s", (language, title, follow) => {
    const card = { follow, title };
    const document = cardDocument(card, language, { end: 5, start: 0 });
    for (const word of title.split(" ")) {
      expect(document).toContain(word);
    }
    expect(document).toContain(follow.slice(0, 8));
    expect(document).toContain("\\pos(540,740)");
    expect(document).toContain("\\pos(540,1160)");
    expect(document).toMatch(/\\fs(8\d|9\d|10\d|110)/);
    expect(document).not.toContain("Comment");
    expect(document).not.toContain("کامنت");
    expect(document).not.toContain("MORE");
    expect(cardNarration(card, language)).toBe(title);
  });

  it("keeps the end-of-story card unchanged", () => {
    const document = cardDocument({ title: "The End" }, "en", { end: 5, start: 0 });
    expect(document).toContain("\\pos(540,960)");
    expect(document).not.toContain("Follow so you don't miss");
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

describe("the vote card size", () => {
  it("draws the question large enough to read on a phone", () => {
    const document = cardDocument(card, "fa", { end: 5, start: 0 });
    expect(document).toContain("{\\fs150}");
    expect(document).toContain("\\fs120");
    expect(document).toContain("\\fs80");
  });
});
