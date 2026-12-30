import { describe, expect, it } from "vitest";
import { assColor, wrapText } from "./ass";
import { cardDocument } from "./card";
import { cardNarration, continueInvite, endTitle } from "./card-words";
import type { Card } from "./reel";
import { fitTitle } from "./title-fit";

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

describe("a continuation card", () => {
  it.each(["en", "fa"] as const)("draws the title and the comment invitation in %s", (language) => {
    const title = endTitle("to_be_continued", language);
    const invite = continueInvite(language);
    const card = { invite, title };
    const fitted = fitTitle(title);
    const document = cardDocument(card, language, { end: 5, start: 0 });
    expect(document).toContain(`\\fs${String(fitted.size)}`);
    expect(document).toContain(invite.word);
    expect(document).toContain(invite.sentence);
    expect(document).toContain("\\p1");
    expect(document).toContain(`\\fs${String(language === "en" ? 106 : 112)}`);
    expect(document).toContain("\\fs140");
    expect(document).toContain("\\pos(540,760)");
    expect(document).toContain("\\pos(540,1188)");
    expect(document).toContain("\\pos(540,1430)");
    expect(fitted.size).toBeGreaterThan(140);
    expect(document).not.toContain("Like");
    expect(document).not.toContain("لایک");
    expect(document.toLowerCase()).not.toContain("vote");
    expect(document).not.toContain("رای بده");
  });

  it.each(["en", "fa"] as const)("speaks the title and the invitation once in %s", (language) => {
    const title = endTitle("to_be_continued", language);
    const invite = continueInvite(language);
    const spoken = cardNarration({ invite, title }, language);
    expect(spoken).toBe(`${title}. ${invite.spoken}`);
    expect(spoken.startsWith(`${title}. `)).toBe(true);
    expect(spoken.endsWith(invite.spoken)).toBe(true);
    expect(spoken.split(invite.spoken)).toHaveLength(2);
    expect(spoken.toLowerCase()).not.toContain("like");
    expect(spoken).not.toContain("لایک");
    expect(spoken.toLowerCase()).not.toContain("vote");
  });
});

describe("an end card", () => {
  it.each([
    ["en", "The End"],
    ["fa", "پایان"],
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
    expect(document).not.toContain("MORE");
    expect(document).not.toContain("لایک");
    expect(document).not.toContain("کامنت");
    expect(document).not.toContain("ادامه");
    expect(document).not.toContain("{\\fs150}");
    expect(document).toMatch(/\\fs\d+/);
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
