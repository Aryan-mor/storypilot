import type { ChatOrder } from "@packages/protocol/chat";
import type { JobOrder, JobReport } from "@packages/protocol/jobs";
import type { OnConnected } from "@packages/protocol/peer";
import { connectFlowDesk } from "../flow/flow-desk";
import { connectGeminiDesk } from "../gemini/gemini-desk";

const isForGemini = (order: JobOrder): order is ChatOrder =>
  order.type === "chatStart" || order.type === "chatStop";

/** Hands each order to the site that it is for. */
export const connectDesks: OnConnected<JobOrder, JobReport> = (send) => {
  const flow = connectFlowDesk(send);
  const gemini = connectGeminiDesk(send);
  return {
    closed: () => {
      flow.closed();
      gemini.closed();
    },
    receive: (order) => {
      if (isForGemini(order)) {
        gemini.receive(order);
      } else {
        flow.receive(order);
      }
    },
  };
};
