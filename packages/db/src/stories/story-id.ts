import { z } from "zod";

export const storyIdSchema = z.uuid().brand<"StoryId">();
export type StoryId = z.infer<typeof storyIdSchema>;
