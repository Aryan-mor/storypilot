import { z } from "zod";
import { defineTool } from "../define-tool";
import { READ } from "../hints";
import { HELP_TOPICS } from "./help-topics";

type Topic = keyof typeof HELP_TOPICS;

const TOPICS = Object.keys(HELP_TOPICS) as [Topic, ...Topic[]];

const listTopics = () => TOPICS.map((topic) => ({ title: HELP_TOPICS[topic].title, topic }));

/** Sent to every agent when it connects, so it stays short. */
export const INSTRUCTIONS = `StoryPilot makes story videos for Instagram and YouTube: project > story > episode > script > pictures > voice > video > post. Characters and places are in one library.
Before you start, read help_get with the topics workflow and approvals. Before you write a script, a cover or a shot prompt, load the enabled helper skills of its category (topic helperSkills). Topics: ${TOPICS.join(", ")}.
The approve tools approve for real and the publish tools post for real: use them only when the user asked. Drawing, recording and AI writing spend the user's credits. Long work returns at once: watch it with the status tool it names.
Where a tool description says that the user does something in the app, you can also do it with a tool when the user asked you to, except for keys, sign-ins, plugins, connections and lifting a warning.`;

export const HELP_TOOL = defineTool({
  annotations: READ,
  description:
    "How to work with StoryPilot. Without topic, it lists the topics. Read workflow and approvals before you start.",
  input: z.object({ topic: z.enum(TOPICS).optional() }),
  name: "help_get",
  run: (_app, { topic }) => (topic ? HELP_TOPICS[topic] : listTopics()),
});
