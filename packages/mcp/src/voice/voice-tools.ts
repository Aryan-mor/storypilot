import { z } from "zod";
import { RECORD_MODES } from "@packages/core/voice/recorder";
import { approveRecordings } from "@packages/core/voice/voice-parts";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { languageSchema } from "@packages/db/episodes/languages";
import { recordingIdSchema } from "@packages/db/recordings/recording-file";
import { defineTool } from "../define-tool";
import { APPROVE, READ, SPEND, STOP } from "../hints";
import { APPROVES, SPENDS } from "../notes";
import { started } from "../tool-result";

const language = languageSchema.optional().describe("Left out, the source language");

export const VOICE_TOOLS = [
  defineTool({
    annotations: SPEND,
    description: `Record the voice of an episode. The script must be approved and every speaking character needs a voice (waitingFor in voice_get says what is missing). Without key, everything that is missing and ready is recorded. With key, that part: mode again (default) starts it over, continue records what a stopped recording is missing, together starts over with as few requests as possible. Returns at once. Watch it with voice_status. ${SPENDS}`,
    input: z.object({
      episodeId: episodeIdSchema,
      key: z.string().optional().describe("The key of one part, from voice_get"),
      language,
      mode: z.enum(RECORD_MODES).optional(),
    }),
    name: "voice_record",
    run: ({ recorder }, { episodeId, key, language: wanted, mode }) =>
      started(recorder.record(episodeId, key, mode, wanted), "voice_status"),
  }),
  defineTool({
    annotations: READ,
    description:
      "Read what is being recorded: recording (with the part), failed (with the problem) or idle. voice_get shows what is recorded.",
    input: z.object({}),
    name: "voice_status",
    run: ({ recorder }) => recorder.state(),
  }),
  defineTool({
    annotations: STOP,
    description:
      "Stop the recording, also one that the user started. What was recorded already is kept.",
    input: z.object({}),
    name: "voice_stop",
    run: ({ recorder }) => {
      recorder.stop();
    },
  }),
  defineTool({
    annotations: APPROVE,
    description: `Approve recordings of an episode, each by the key of its part and recording.id from voice_get. The video needs all of them. You cannot hear them through MCP, so approve only when the user listened to them or told you to approve without that. ${APPROVES}`,
    input: z.object({
      episodeId: episodeIdSchema,
      language,
      recordings: z.array(z.object({ key: z.string(), recordingId: recordingIdSchema })).min(1),
    }),
    name: "voice_approve",
    run: ({ db }, { episodeId, language: wanted, recordings }) => {
      approveRecordings(db, episodeId, recordings, wanted);
    },
  }),
];
