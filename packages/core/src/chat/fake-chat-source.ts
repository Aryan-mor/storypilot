import type { ChatHooks, ChatSource, ChatTask } from "./chat-source";

export interface FakeChatStart {
  hooks: ChatHooks;
  isStopped: boolean;
  task: ChatTask;
}

/** For tests: a chat that only writes down what it is asked, oldest first. */
export const createFakeChat = (): { source: ChatSource; starts: FakeChatStart[] } => {
  const starts: FakeChatStart[] = [];
  const source: ChatSource = {
    usesTabgate: true,
    start: (task, hooks) => {
      const started: FakeChatStart = { hooks, isStopped: false, task };
      starts.push(started);
      return {
        ok: true,
        step: "opening",
        stop: () => {
          started.isStopped = true;
        },
      };
    },
  };
  return { source, starts };
};
