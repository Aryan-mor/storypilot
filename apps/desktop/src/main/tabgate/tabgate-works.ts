import { FLOW_SERVICE, GEMINI_SERVICE } from "@packages/services/service-types";
import type { ServiceStore } from "@packages/services/settings";

/** The work that goes through tabgate. Without a choice, Gemini writes and Flow draws. */
export const tabgateWorks = ({ choices }: ServiceStore): ("chat" | "picture")[] => {
  const works = [
    { builtIn: GEMINI_SERVICE, work: "chat" as const },
    { builtIn: FLOW_SERVICE, work: "picture" as const },
  ];
  return works
    .filter(({ builtIn, work }) => (choices[work]?.serviceId ?? builtIn) === builtIn)
    .map(({ work }) => work);
};
