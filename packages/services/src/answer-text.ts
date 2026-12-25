import { MAX_ANSWER_LENGTH } from "@packages/protocol/limits";

export const checkAnswer = (text: string): string => {
  if (text.trim() === "") {
    throw new Error("The answer is empty.");
  }
  if (text.length > MAX_ANSWER_LENGTH) {
    throw new Error("The answer is longer than allowed.");
  }
  return text;
};
