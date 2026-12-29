import { and, eq } from "drizzle-orm";
import type { CharacterId } from "../characters/character-id";
import { characterVoices } from "../characters/table";
import type { Database } from "../database";
import type { Language } from "../episodes/languages";
import { narratorVoices } from "./table";

export const findCharacterVoice = (
  db: Database,
  id: CharacterId,
  language: Language,
): string | undefined =>
  db
    .select()
    .from(characterVoices)
    .where(and(eq(characterVoices.characterId, id), eq(characterVoices.language, language)))
    .get()?.voice;

export const chooseCharacterVoice = (
  db: Database,
  id: CharacterId,
  language: Language,
  voice: string,
): void => {
  db.insert(characterVoices)
    .values({ characterId: id, language, voice })
    .onConflictDoUpdate({
      set: { voice },
      target: [characterVoices.characterId, characterVoices.language],
    })
    .run();
};

export const listCharacterVoices = (
  db: Database,
  id: CharacterId,
): { language: Language; voice: string }[] =>
  db.select().from(characterVoices).where(eq(characterVoices.characterId, id)).all();

export const findNarratorVoice = (db: Database, language: Language): string | undefined =>
  db.select().from(narratorVoices).where(eq(narratorVoices.language, language)).get()?.voice;

export const chooseNarratorVoice = (db: Database, language: Language, voice: string): void => {
  db.insert(narratorVoices)
    .values({ language, voice })
    .onConflictDoUpdate({ set: { voice }, target: narratorVoices.language })
    .run();
};
