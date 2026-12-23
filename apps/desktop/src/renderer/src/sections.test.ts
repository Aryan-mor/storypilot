import { describe, expect, it } from "vitest";
import {
  CHANNEL_SECTIONS,
  findSection,
  SETTINGS,
  STUDIO_SECTIONS,
  SYSTEM_SECTIONS,
} from "./sections";

const SLUGS = [...STUDIO_SECTIONS, ...CHANNEL_SECTIONS, ...SYSTEM_SECTIONS].map(({ slug }) => slug);

describe("sections", () => {
  it("gives every section its own address", () => {
    const paths = [SETTINGS.path, ...SLUGS.map((slug) => `/${slug}`)];
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("finds a section by its slug", () => {
    expect(findSection("stories")?.title).toBe("Stories");
    expect(findSection("missing")).toBeUndefined();
  });
});
