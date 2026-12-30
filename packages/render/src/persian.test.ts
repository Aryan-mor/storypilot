import { describe, expect, it } from "vitest";
import { cardDocument } from "./card";
import { subtitlesDocument } from "./subtitles";

describe("Persian on screen", () => {
  it("writes a Persian hook and subtitle with automatic direction", () => {
    const document = subtitlesDocument([{ end: 2, start: 0.2, text: "یک نامه آمد." }], {
      end: 2,
      start: 0,
      text: "نامه‌ای که دیر رسید",
    });
    expect(document).toContain("Encoding");
    expect(document).toContain(",-1");
    expect(document).toContain("یک نامه آمد.");
    expect(document).toContain("نامه‌ای که دیر رسید");
  });

  it("keeps mixed English and digits in a Persian line", () => {
    const document = subtitlesDocument([{ end: 2, start: 0, text: "Mina 20 سال صبر کرد." }]);
    expect(document).toContain("Mina 20 سال صبر کرد.");
  });

  it("draws a Persian vote card with Persian digits", () => {
    const document = cardDocument(
      {
        options: [
          { action: "comment", text: "نامه را بخواند" },
          { action: "comment", text: "نامه را بسوزاند" },
        ],
        question: "مینا چه کند؟",
      },
      "fa",
      { end: 5, start: 0 },
    );
    expect(document).toContain("مینا چه کند؟");
    expect(document).toContain("کامنت کن ۱");
    expect(document).toContain("کامنت کن ۲");
    expect(document).not.toContain("لایک");
  });

  it("draws the Persian continuation invitation with ادامه in a badge", () => {
    const document = cardDocument(
      {
        invite: {
          sentence: "برای قسمت بعد کامنت کن:",
          line: "برای قسمت بعد کامنت کن: ادامه",
          spoken: "برای قسمت بعد کامنت کن: ادامه.",
          word: "ادامه",
        },
        title: "ادامه دارد",
      },
      "fa",
      { end: 5, start: 0 },
    );
    expect(document).toContain("ادامه دارد");
    expect(document).toContain("برای قسمت بعد کامنت کن:");
    expect(document).toContain("ادامه");
    expect(document).toContain("\\p1");
    expect(document).not.toContain("لایک");
  });
});
