import { z } from "zod";
import { PROJECT_GONE, toProblem } from "@packages/core/problem";
import { MAX_NOTES_LENGTH } from "@packages/core/publish/publish-limits";
import {
  chooseChannels,
  readPublishView,
  readSchedule,
  refreshPosts,
} from "@packages/core/publish/publish-views";
import { postTextSchema } from "@packages/core/publish/text-schema";
import { startText } from "@packages/core/publish/write-text";
import { mustEpisodeLanguage } from "@packages/core/stories/story-languages";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { languageSchema } from "@packages/db/episodes/languages";
import { listProjectChannels } from "@packages/db/posts/query";
import { projectIdSchema, type ProjectId } from "@packages/db/projects/project-id";
import { findProject } from "@packages/db/projects/query";
import type { AppContext } from "../app-context";
import { defineTool } from "../define-tool";
import { ASK_OUTSIDE, CHANGE_OUTSIDE, PUBLISH, READ, SPEND, STOP } from "../hints";
import { POSTS, SPENDS } from "../notes";
import { started } from "../tool-result";

const NOT_CONNECTED = "Postiz is not connected. Only the user can connect it, on the Accounts page";

const language = languageSchema.optional().describe("Left out, the source language");

const mustFindProject = ({ db }: AppContext, id: ProjectId): void => {
  if (!findProject(db, id)) {
    throw new Error(PROJECT_GONE);
  }
};

const mustBeConnected = ({ postiz }: AppContext): void => {
  if (!postiz.isConnected()) {
    throw new Error(NOT_CONNECTED);
  }
};

const readChannels = async (app: AppContext, projectId: ProjectId) => {
  mustFindProject(app, projectId);
  const chosen = listProjectChannels(app.db, projectId);
  const view = { chosen, connected: [], isConnected: app.postiz.isConnected(), problem: "" };
  if (!view.isConnected) {
    return view;
  }
  try {
    return { ...view, connected: await app.postiz.client().channels() };
  } catch (error) {
    return { ...view, problem: toProblem(error).problem };
  }
};

export const PUBLISH_TOOLS = [
  defineTool({
    annotations: SPEND,
    description: `Have the app's AI write the title, caption and hashtags of an episode, or change the saved ones as notes say. The episode needs a script, in that language. It replaces the saved text. Returns at once. Watch it with writing_status, then read it with publish_getText. To write it yourself instead, use publish_saveText. ${SPENDS}`,
    input: z.object({
      episodeId: episodeIdSchema,
      language,
      notes: z.string().trim().max(MAX_NOTES_LENGTH).optional(),
    }),
    name: "publish_writeText",
    run: (app, { episodeId, language: wanted, notes }) =>
      started(startText(app, episodeId, notes, wanted), "writing_status"),
  }),
  defineTool({
    annotations: ASK_OUTSIDE,
    description:
      "Read the channels of a project: chosen are those that its videos can be posted to, and connected are all that Postiz offers.",
    input: z.object({ projectId: projectIdSchema }),
    name: "publish_getChannels",
    run: (app, { projectId }) => readChannels(app, projectId),
  }),
  defineTool({
    annotations: CHANGE_OUTSIDE,
    description:
      "Choose the channels of a project, by their ids from connected in publish_getChannels. The list replaces the chosen one. Posts that are scheduled stay.",
    input: z.object({ channelIds: z.array(z.string()), projectId: projectIdSchema }),
    name: "publish_chooseChannels",
    run: async (app, { channelIds, projectId }) => {
      mustFindProject(app, projectId);
      mustBeConnected(app);
      const known = await app.postiz.client().channels();
      const unknown = channelIds.filter((id) => !known.some((channel) => channel.id === id));
      if (unknown.length > 0) {
        throw new Error(
          `Postiz has no channel with the id ${unknown.join(", ")}. See publish_getChannels`,
        );
      }
      chooseChannels(app.db, known, projectId, channelIds);
      return listProjectChannels(app.db, projectId);
    },
  }),
  defineTool({
    annotations: READ,
    description:
      "Read the posts of an episode in one language as last known, with the channels of its project, whether Postiz is connected, and the job that schedules now. publish_refresh asks Postiz.",
    input: z.object({ episodeId: episodeIdSchema, language }),
    name: "publish_get",
    run: (app, { episodeId, language: wanted }) => readPublishView(app, episodeId, wanted),
  }),
  defineTool({
    annotations: READ,
    description: "Read the schedule: the posts of all episodes by their time, as last known.",
    input: z.object({}),
    name: "publish_getSchedule",
    run: (app) => readSchedule(app),
  }),
  defineTool({
    annotations: CHANGE_OUTSIDE,
    description:
      "Check the posts: ask Postiz about those of one episode or of all, and save what it says. For one episode it also returns the channels that are switched off and the next free time of each channel without a post.",
    input: z.object({ episodeId: episodeIdSchema.optional() }),
    name: "publish_refresh",
    run: (app, { episodeId }) => {
      mustBeConnected(app);
      return refreshPosts(app, episodeId);
    },
  }),
  defineTool({
    annotations: PUBLISH,
    description: `Schedule the video of an episode, or post it now. It needs a current video (video.key from video_status), a connected Postiz, and channels of the project without a post of this episode. A video is only made from approved pictures and recordings. The text is saved and sent exactly as given. Returns at once. Watch it with publish_status, then read publish_get. ${POSTS}`,
    input: z.object({
      channels: z
        .array(
          z.object({
            channelId: z.string(),
            time: z.iso
              .datetime({ offset: true })
              .nullable()
              .describe("When, such as 2027-01-05T18:00:00+01:00. null posts it now"),
          }),
        )
        .min(1, "Choose a channel"),
      coverMs: z
        .number()
        .int()
        .nonnegative()
        .describe("Where the Instagram cover frame is in the video. publish_getText has it"),
      episodeId: episodeIdSchema,
      language: languageSchema,
      text: postTextSchema,
      videoKey: z.string().min(1).describe("video.key of the video that you mean"),
    }),
    name: "publish_schedule",
    run: (app, { channels, ...approval }) => {
      mustEpisodeLanguage(app.db, approval.episodeId, approval.language);
      mustBeConnected(app);
      const timed = channels.map(({ channelId, time }) => ({
        channelId,
        time: time === null ? null : new Date(time),
      }));
      return started(app.publisher.publish({ ...approval, channels: timed }), "publish_status");
    },
  }),
  defineTool({
    annotations: READ,
    description:
      "Read the job that schedules posts: working (with its step, and whether it can still be stopped), failed (with the problem, which also says what was scheduled) or idle.",
    input: z.object({}),
    name: "publish_status",
    run: ({ publisher }) => publisher.job(),
  }),
  defineTool({
    annotations: STOP,
    description:
      "Stop scheduling. It works only before the first post is sent (canStop in publish_status). After that, take posts back with publish_takeBack.",
    input: z.object({}),
    name: "publish_stop",
    run: ({ publisher }) => {
      const job = publisher.job();
      if (job.state === "working" && !job.canStop) {
        throw new Error("The posts are being sent, so this cannot be stopped anymore");
      }
      publisher.stop();
    },
  }),
  defineTool({
    annotations: PUBLISH,
    description: `Take back a post that waits, which deletes it in Postiz. A post that is out, or about to go out, cannot be taken back. ${POSTS}`,
    input: z.object({
      channelId: z.string(),
      episodeId: episodeIdSchema,
      language: languageSchema,
    }),
    name: "publish_takeBack",
    run: async ({ db, publisher }, { channelId, episodeId, language: wanted }) => {
      mustEpisodeLanguage(db, episodeId, wanted);
      await publisher.takeBack(episodeId, channelId, wanted);
    },
  }),
];
