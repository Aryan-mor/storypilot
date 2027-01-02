import { describe, expect, it } from "vitest";
import type { FoundFace } from "./face";
import { faceOf } from "./match-faces";

const face = (look: number, x = 0): FoundFace => ({
  box: { height: 0.1, width: 0.1, x, y: 0.2 },
  descriptor: new Float32Array([look, 0]),
});

const people = [
  { faces: [face(0)], id: "olivia" },
  { faces: [face(0.4)], id: "victoria" },
];

describe("faceOf", () => {
  it("gives each face to one person, the closest pairs first", () => {
    const found = [face(0.15, 0.1), face(0.35, 0.7)];
    expect(faceOf(found, people, "olivia")?.x).toBe(0.1);
    expect(faceOf(found, people, "victoria")?.x).toBe(0.7);
  });

  it("takes the closest sheet face of a person", () => {
    const known = [{ faces: [face(5), face(0.1)], id: "olivia" }];
    expect(faceOf([face(0, 0.3)], known, "olivia")?.x).toBe(0.3);
  });

  it("gives nothing when no face looks like the person", () => {
    expect(faceOf([face(2)], people, "olivia")).toBeNull();
    expect(faceOf([], people, "olivia")).toBeNull();
    expect(faceOf([face(0)], [{ faces: [], id: "olivia" }], "olivia")).toBeNull();
  });

  it("does not give one face to two people", () => {
    expect(faceOf([face(0.1)], people, "victoria")).toBeNull();
  });
});
