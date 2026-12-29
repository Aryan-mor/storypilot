import { readFileSync } from "node:fs";
import path from "node:path";

/** Width of Vazirmatn ExtraBold, after Arabic joining, in the pixels ASS uses for a size. */

const FONT_FILE = path.resolve(import.meta.dirname, "../assets/fonts/Vazirmatn-ExtraBold.ttf");
/** ASS Fontsize is the Windows font height, not the em square. */
let sizeUnits = 3500;

const ZWNJ = 0x200c;
const ZWJ = 0x200d;
const TATWEEL = 0x0640;

type Join = "cause" | "dual" | "none" | "right" | "transparent";
type Form = "fina" | "init" | "isol" | "medi" | "none";

interface Font {
  advance: (glyph: number) => number;
  forms: { fina?: GsubLookup; init?: GsubLookup; medi?: GsubLookup };
  glyphId: (code: number) => number;
  lookups: GsubLookup[];
}

interface GsubLookup {
  substitutions: Substitution[];
  type: number;
}

type Substitution =
  | { coverage: Coverage; kind: "single"; replace: (glyph: number, index: number) => number }
  | { coverage: Coverage; kind: "ligature"; sets: Ligature[][] };

type Coverage = (glyph: number) => number;

interface Ligature {
  components: readonly number[];
  glyph: number;
}

const u16 = (buf: Buffer, offset: number): number => buf.readUInt16BE(offset);
const i16 = (buf: Buffer, offset: number): number => buf.readInt16BE(offset);
const u32 = (buf: Buffer, offset: number): number => buf.readUInt32BE(offset);

const tableMap = (buf: Buffer): Map<string, number> => {
  const tables = new Map<string, number>();
  const count = u16(buf, 4);
  for (let index = 0; index < count; index += 1) {
    const offset = 12 + index * 16;
    tables.set(buf.toString("ascii", offset, offset + 4), u32(buf, offset + 8));
  }
  return tables;
};

const need = (tables: Map<string, number>, tag: string): number => {
  const offset = tables.get(tag);
  if (offset === undefined) {
    throw new Error(`The title font has no ${tag} table`);
  }
  return offset;
};

const cmapFormat4 = (buf: Buffer, offset: number): ((code: number) => number) => {
  const segs = u16(buf, offset + 6) / 2;
  const endAt = offset + 14;
  const startAt = endAt + 2 + segs * 2;
  const deltaAt = startAt + segs * 2;
  const rangeAt = deltaAt + segs * 2;
  return (code) => {
    for (let index = 0; index < segs; index += 1) {
      const start = u16(buf, startAt + index * 2);
      const end = u16(buf, endAt + index * 2);
      if (code < start || code > end) {
        continue;
      }
      const delta = i16(buf, deltaAt + index * 2);
      const range = u16(buf, rangeAt + index * 2);
      if (range === 0) {
        return (code + delta) & 0xffff;
      }
      const glyph = u16(buf, rangeAt + index * 2 + range + (code - start) * 2);
      return glyph === 0 ? 0 : (glyph + delta) & 0xffff;
    }
    return 0;
  };
};

const readCoverage = (buf: Buffer, offset: number): Coverage => {
  const format = u16(buf, offset);
  if (format === 1) {
    const count = u16(buf, offset + 2);
    const glyphs = Array.from({ length: count }, (_, index) => u16(buf, offset + 4 + index * 2));
    return (glyph) => glyphs.indexOf(glyph);
  }
  const count = u16(buf, offset + 2);
  const ranges = Array.from({ length: count }, (_, index) => {
    const at = offset + 4 + index * 6;
    return { end: u16(buf, at + 2), start: u16(buf, at), startIndex: u16(buf, at + 4) };
  });
  return (glyph) => {
    const range = ranges.find(({ end, start }) => glyph >= start && glyph <= end);
    return range ? range.startIndex + (glyph - range.start) : -1;
  };
};

const readLigature = (buf: Buffer, offset: number): Ligature => {
  const count = u16(buf, offset + 2);
  return {
    components: Array.from({ length: Math.max(0, count - 1) }, (_, index) =>
      u16(buf, offset + 4 + index * 2),
    ),
    glyph: u16(buf, offset),
  };
};

const readLookup = (buf: Buffer, offset: number): GsubLookup => {
  const type = u16(buf, offset);
  const subCount = u16(buf, offset + 4);
  const substitutions: Substitution[] = [];
  for (let index = 0; index < subCount; index += 1) {
    const sub = offset + u16(buf, offset + 6 + index * 2);
    if (type === 1) {
      const format = u16(buf, sub);
      const coverage = readCoverage(buf, sub + u16(buf, sub + 2));
      substitutions.push({
        coverage,
        kind: "single",
        replace:
          format === 1
            ? (glyph) => (glyph + i16(buf, sub + 4)) & 0xffff
            : (_glyph, at) => u16(buf, sub + 6 + at * 2),
      });
    }
    if (type === 4) {
      const coverage = readCoverage(buf, sub + u16(buf, sub + 2));
      const setCount = u16(buf, sub + 4);
      const sets = Array.from({ length: setCount }, (_, set) => {
        const setAt = sub + u16(buf, sub + 6 + set * 2);
        const ligCount = u16(buf, setAt);
        return Array.from({ length: ligCount }, (_, lig) =>
          readLigature(buf, setAt + u16(buf, setAt + 2 + lig * 2)),
        );
      });
      substitutions.push({ coverage, kind: "ligature", sets });
    }
  }
  return { substitutions, type };
};

const featureLookups = (buf: Buffer, featureList: number, tag: string): number[] => {
  const count = u16(buf, featureList);
  const found: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const record = featureList + 2 + index * 6;
    if (buf.toString("ascii", record, record + 4) !== tag) {
      continue;
    }
    const feature = featureList + u16(buf, record + 4);
    const lookupCount = u16(buf, feature + 2);
    for (let lookup = 0; lookup < lookupCount; lookup += 1) {
      found.push(u16(buf, feature + 4 + lookup * 2));
    }
  }
  return found;
};

const loadFont = (): Font => {
  const buf = readFileSync(FONT_FILE);
  const tables = tableMap(buf);
  const cmap = need(tables, "cmap");
  const encodingCount = u16(buf, cmap + 2);
  let cmapOffset = 0;
  for (let index = 0; index < encodingCount; index += 1) {
    const record = cmap + 4 + index * 8;
    if (u16(buf, record) === 3 && u16(buf, record + 2) === 1) {
      cmapOffset = cmap + u32(buf, record + 4);
    }
  }
  if (cmapOffset === 0) {
    throw new Error("The title font has no Unicode cmap");
  }
  const os2 = tables.get("OS/2");
  if (os2 !== undefined) {
    sizeUnits = u16(buf, os2 + 74) + u16(buf, os2 + 76);
  }
  const hmtx = need(tables, "hmtx");
  const metrics = u16(buf, need(tables, "hhea") + 34);
  const gsub = need(tables, "GSUB");
  const lookupList = gsub + u16(buf, gsub + 8);
  const lookupCount = u16(buf, lookupList);
  const lookups = Array.from({ length: lookupCount }, (_, index) =>
    readLookup(buf, lookupList + u16(buf, lookupList + 2 + index * 2)),
  );
  const featureList = gsub + u16(buf, gsub + 6);
  const wanted = ["ccmp", "rlig", "liga"].flatMap((tag) => featureLookups(buf, featureList, tag));
  const formLookup = (tag: string): GsubLookup | undefined => {
    const index = featureLookups(buf, featureList, tag)[0];
    return index === undefined ? undefined : lookups[index];
  };
  return {
    advance: (glyph) => u16(buf, hmtx + Math.min(glyph, metrics - 1) * 4),
    forms: { fina: formLookup("fina"), init: formLookup("init"), medi: formLookup("medi") },
    glyphId: cmapFormat4(buf, cmapOffset),
    lookups: wanted.flatMap((index) => {
      const lookup = lookups[index];
      return lookup ? [lookup] : [];
    }),
  };
};

let cached: ReturnType<typeof loadFont> | undefined;
const font = (): ReturnType<typeof loadFont> => {
  cached ??= loadFont();
  return cached;
};

const inRange = (code: number, start: number, end: number): boolean => code >= start && code <= end;

const joinOf = (code: number): Join => {
  if (code === ZWJ || code === TATWEEL) {
    return "cause";
  }
  if (code === ZWNJ) {
    return "none";
  }
  if (
    inRange(code, 0x064b, 0x065f) ||
    code === 0x0670 ||
    inRange(code, 0x06d6, 0x06ed) ||
    inRange(code, 0x08d4, 0x08ff)
  ) {
    return "transparent";
  }
  if (
    inRange(code, 0x0622, 0x0625) ||
    code === 0x0627 ||
    code === 0x0629 ||
    inRange(code, 0x062f, 0x0632) ||
    code === 0x0648 ||
    inRange(code, 0x0671, 0x0673) ||
    inRange(code, 0x0675, 0x0677) ||
    inRange(code, 0x0688, 0x0699) ||
    code === 0x06c0 ||
    inRange(code, 0x06c2, 0x06cb) ||
    code === 0x06cd ||
    code === 0x06cf ||
    inRange(code, 0x06d2, 0x06d3) ||
    code === 0x06d5 ||
    inRange(code, 0x06ee, 0x06ef)
  ) {
    return "right";
  }
  if (
    inRange(code, 0x0620, 0x06ff) ||
    inRange(code, 0x0750, 0x077f) ||
    inRange(code, 0x08a0, 0x08ff)
  ) {
    return "dual";
  }
  return "none";
};

const joinsNext = (join: Join): boolean => join === "dual" || join === "cause";
const joinsPrev = (join: Join): boolean => join === "dual" || join === "right" || join === "cause";

const neighbor = (joins: readonly Join[], index: number, step: number): Join | undefined => {
  for (let at = index + step; at >= 0 && at < joins.length; at += step) {
    const join = joins[at];
    if (join !== "transparent") {
      return join;
    }
  }
  return undefined;
};

const formsOf = (codes: readonly number[]): Form[] => {
  const joins = codes.map(joinOf);
  return joins.map((join, index) => {
    if (join === "none" || join === "transparent") {
      return "none";
    }
    const prev = neighbor(joins, index, -1);
    const next = neighbor(joins, index, 1);
    const fromPrev = prev !== undefined && joinsNext(prev) && joinsPrev(join);
    const toNext = next !== undefined && joinsNext(join) && joinsPrev(next);
    if (fromPrev && toNext) {
      return "medi";
    }
    if (fromPrev) {
      return "fina";
    }
    if (toNext) {
      return "init";
    }
    return "isol";
  });
};

const applySingle = (lookup: GsubLookup | undefined, glyph: number): number => {
  if (!lookup) {
    return glyph;
  }
  for (const substitution of lookup.substitutions) {
    if (substitution.kind !== "single") {
      continue;
    }
    const index = substitution.coverage(glyph);
    if (index >= 0) {
      return substitution.replace(glyph, index);
    }
  }
  return glyph;
};

const applyLigatures = (lookup: GsubLookup, glyphs: number[]): number[] => {
  const next = [...glyphs];
  for (let index = 0; index < next.length; index += 1) {
    const glyph = next[index];
    if (glyph === undefined) {
      continue;
    }
    for (const substitution of lookup.substitutions) {
      if (substitution.kind !== "ligature") {
        continue;
      }
      const set = substitution.sets[substitution.coverage(glyph)];
      const ligature = set?.find(
        ({ components }) =>
          components.every((part, at) => next[index + 1 + at] === part) &&
          index + components.length < next.length,
      );
      if (!ligature) {
        continue;
      }
      next.splice(index, ligature.components.length + 1, ligature.glyph);
      break;
    }
  }
  return next;
};

const shapedGlyphs = (text: string): number[] => {
  const loaded = font();
  const codes = Array.from(text, (letter) => letter.codePointAt(0) ?? 0);
  const forms = formsOf(codes);
  let glyphs = codes.map((code, index) => {
    const glyph = loaded.glyphId(code);
    const form = forms[index];
    if (form === "init" || form === "medi" || form === "fina") {
      return applySingle(loaded.forms[form], glyph);
    }
    return glyph;
  });
  for (const lookup of loaded.lookups) {
    if (lookup.type === 4) {
      glyphs = applyLigatures(lookup, glyphs);
    }
  }
  return glyphs;
};

/** Layout width of `text` at ASS `size`, in pixels. */
export const textWidth = (text: string, size: number): number => {
  const loaded = font();
  const units = shapedGlyphs(text).reduce((sum, glyph) => sum + loaded.advance(glyph), 0);
  font();
  return (units * size) / sizeUnits;
};
