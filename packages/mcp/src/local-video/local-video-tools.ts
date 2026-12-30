import { z } from "zod";
import type { LocalVideoState } from "@packages/local-video/engine-link";
import { defineTool } from "../define-tool";
import { READ } from "../hints";

const nextStep = (state: LocalVideoState): string | null => {
  switch (state.state) {
    case "ready": {
      return null;
    }
    case "broken": {
      return "Tell the user this problem. Only the user can fix it, under Connections in StoryPilot.";
    }
    case "notConnected": {
      return "Ask the user to choose the folder of WanGP under Connections in StoryPilot.";
    }
  }
};

export const LOCAL_VIDEO_TOOLS = [
  defineTool({
    annotations: READ,
    description:
      "Read whether this computer can make videos from pictures: the engine, the graphics card and what is wrong. Installing and choosing the engine is done only by the user in the app.",
    input: z.object({}),
    name: "localVideo_status",
    run: async ({ localVideo }) => {
      const state = await localVideo.read();
      return {
        graphicsCard: state.state === "ready" ? state.card : null,
        nextStep: nextStep(state),
        problem: state.state === "broken" ? state.problem : null,
        state: state.state,
        warnings: state.state === "ready" ? state.warnings : [],
      };
    },
  }),
];
