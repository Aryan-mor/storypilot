import { defineBuiltIn } from "./define-built-in";

export const ENDING_QUESTION_SKILL = defineBuiltIn({
  body: `- Every episode that goes on ends with one question for the viewer and one invite to follow and comment, spoken once. For example: "What will Mina decide next? Follow and comment to see what happens."
- In a to_be_continued episode the question is the teaser, and the app adds the follow invite after it. Write the teaser only, never the invite and never a second question in the last line.
- In a question ending the question and options of the vote are the viewer's question.
- In a sequence script for import, the closing sequence (S_CTA) holds the question and the invite once. Do not repeat them in an earlier line.
- An end_of_story episode closes the story and asks nothing.`,
  category: "script",
  description:
    "Use when you write the last line of an episode, its teaser, its vote or its call to action.",
  name: "Ending question and call to action",
  slug: "ending-question-and-cta",
});
