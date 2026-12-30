import { describe, expect, it } from "vitest";
import { describePerson, type SeenPerson } from "./person-words";

const person = (description: string, rest: Partial<SeenPerson> = {}): SeenPerson => ({
  description,
  kind: null,
  outfit: null,
  subject: "adult",
  ...rest,
});

const look = (seen: SeenPerson, namesClothes = true): string =>
  describePerson(seen, namesClothes).look;

describe("describePerson", () => {
  it.each([
    [
      "Late-20s-looking man; fair skin with light stubble; short, wavy sandy-blonde hair; blue eyes",
      "a man with short, wavy sandy-blonde hair and light stubble",
    ],
    [
      "26 years old, slim, light skin, wavy dark-brown hair reaching her shoulders, no tattoos",
      "a woman with wavy dark-brown hair",
    ],
    [
      "Hair: Long, loose red hair with darker roots.\nEyes: green. She looks tired.",
      "a woman with long, loose red hair",
    ],
    [
      "A man of about 40: solid build, a very long thick black moustache, short black hair, calm",
      "a man with short black hair and a thick black moustache",
    ],
    [
      "A tall woman with long grey hair, 70, thin round glasses",
      "a woman with long grey hair and thin round glasses",
    ],
    ["An old man, no beard, without glasses", "a man"],
    ["Tall and quiet", "a person"],
    ["The wife of a rich man. A woman of 30.", "a man"],
  ])("tells how %j looks", (description, expected) => {
    expect(look(person(description))).toBe(expected);
  });

  it("takes the kind before the words of the description", () => {
    const { noun, possessive, pronoun } = describePerson(
      person("The wife of a rich man", { kind: "woman" }),
      true,
    );
    expect({ noun, possessive, pronoun }).toEqual({
      noun: "woman",
      possessive: "her",
      pronoun: "she",
    });
  });

  it("names the first garment of the look, also from a list with titles", () => {
    const outfit =
      "* **Style & Color:** Slim-fit, classic black two-piece suit.\n* **Shirt:** White dress shirt.";
    expect(look(person("A man", { outfit }))).toBe("a man, in a classic black two-piece suit");
    expect(look(person("A man", { outfit: "An orange raincoat over an ivory jumper" }))).toBe(
      "a man, in an ivory jumper",
    );
    expect(look(person("A man", { outfit }), false)).toBe("a man");
  });

  it("follows a wig and glasses that belong to the look", () => {
    const outfit =
      "A realistic dark-brown wig in a low bun, covering her blonde hair. A grey knit dress. Thin round glasses.";
    expect(look(person("A woman with long blonde hair", { outfit }))).toBe(
      "a woman with dark-brown hair and thin round glasses, in a grey knit dress",
    );
  });

  it("knows children and animals", () => {
    expect(look(person("7 years old, long blonde hair", { kind: "girl", subject: "child" }))).toBe(
      "a girl with long blonde hair",
    );
    expect(look(person("Small for its age", { subject: "child" }))).toBe("a child");
    expect(describePerson(person("A black cat of his", { subject: "animal" }), true)).toMatchObject(
      {
        look: "an animal",
        possessive: "its",
      },
    );
  });
});
