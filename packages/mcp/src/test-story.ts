import type { TestApp } from "./test-app";

export interface Story {
  characterId: string;
  episodeId: string;
  projectId: string;
}

interface Sheet {
  approvedAt: string | null;
  id: string;
  picture: string;
}

export interface Item {
  drawWaitingFor: string | null;
  id: string;
  picture: string | null;
  waitingFor: string | null;
}

export interface Storyboard {
  places: Item[];
  scenes: Item[];
  shots: Item[];
}

export interface Script {
  approvedAt: string | null;
  id: string;
  scenes: { id: string; shots: { id: string; picture: string }[] }[];
}

interface VoicePart {
  key: string;
  recording: { id: string } | null;
}

export interface VideoStatus {
  job: { state: string };
  missing: string[];
  video: { isCurrent: boolean; key: string } | null;
}

export const TEXT = {
  caption: "What should she do?",
  hashtags: ["#a", "#b", "#c"],
  title: "The letter",
};

export const createStory = async ({ ok }: TestApp): Promise<Story> => {
  const { id: projectId } = await ok<{ id: string }>("projects_create", { name: "Project" });
  const story = await ok<{ id: string }>("stories_create", { projectId, title: "Story" });
  const [episode] = await ok<{ id: string }[]>("episodes_list", { storyId: story.id });
  const episodeId = episode?.id ?? "";
  const { id: characterId } = await ok<{ id: string }>("characters_create", {
    description: "A tall woman with black hair",
    episodeId,
    kind: "woman",
    name: "Sara",
  });
  await ok("characters_chooseVoice", { id: characterId, voice: "Kore" });
  return { characterId, episodeId, projectId };
};

export const sheetOf = async (
  { ok }: TestApp,
  { characterId, episodeId }: Story,
): Promise<Sheet> => {
  const characters = await ok<Sheet[]>("characters_list", { episodeId });
  const character = characters.find(({ id }) => id === characterId);
  return character ?? { approvedAt: null, id: characterId, picture: "" };
};

export const approveSheet = async (app: TestApp, story: Story): Promise<string> => {
  const { characterId } = story;
  await app.ok("characters_drawSheet", { characterId });
  await app.deliver();
  const { picture } = await sheetOf(app, story);
  await app.ok("characters_approveSheet", { characterId, picture });
  return picture;
};

export const scriptOf = async ({ ok }: TestApp, { episodeId }: Story): Promise<Script> => {
  const { script } = await ok<{ script: Script }>("scripts_get", { episodeId });
  return script;
};

export const saveScript = async (app: TestApp, story: Story): Promise<Script> => {
  const { characterId, episodeId } = story;
  const shot = (picture: string, speaker: string | null, text: string) => ({
    characters: [{ id: characterId }],
    lines: [{ speaker, style: "calm", text }],
    motion: "static",
    picture,
  });
  await app.ok("scripts_save", {
    episodeId,
    idea: "A letter",
    language: "en",
    script: {
      hook: "A letter",
      options: ["Open it", "Burn it"],
      places: [{ description: "A small bakery", name: "bakery" }],
      question: "What now?",
      scenes: [
        {
          place: "bakery",
          shots: [
            shot("She finds a letter", null, "A letter came."),
            shot("She reads it", characterId, "Who sent this?"),
          ],
          time: "dawn",
        },
      ],
    },
  });
  return scriptOf(app, story);
};

export const approveScript = async (app: TestApp, story: Story): Promise<void> => {
  const { id } = await saveScript(app, story);
  await app.ok("scripts_approve", { episodeId: story.episodeId, scriptId: id });
};

export const storyboardOf = ({ ok }: TestApp, { episodeId }: Story): Promise<Storyboard> =>
  ok<Storyboard>("storyboard_get", { episodeId });

const approveItems = async (app: TestApp, story: Story, items: Item[]): Promise<void> => {
  await app.ok("storyboard_approvePictures", {
    episodeId: story.episodeId,
    pictures: items.map(({ id, picture }) => ({ itemId: id, picture })),
  });
};

/** From a sheet that is not drawn yet to approved pictures of the place and both shots. */
export const approvePictures = async (app: TestApp, story: Story): Promise<void> => {
  const { episodeId } = story;
  await approveSheet(app, story);
  await approveScript(app, story);
  await app.ok("storyboard_draw", { episodeId, kind: "place" });
  await app.deliver();
  await approveItems(app, story, (await storyboardOf(app, story)).places);
  await app.ok("storyboard_draw", { episodeId, kind: "shot" });
  await app.deliver();
  await app.deliver();
  await approveItems(app, story, (await storyboardOf(app, story)).shots);
};

export const voiceOf = ({ ok }: TestApp, { episodeId }: Story): Promise<VoicePart[]> =>
  ok<VoicePart[]>("voice_get", { episodeId });

export const approveVoice = async (app: TestApp, story: Story): Promise<void> => {
  const { episodeId } = story;
  await app.ok("voice_record", { episodeId });
  await app.settle<{ state: string }>("voice_status", ({ state }) => state === "recording");
  const parts = await voiceOf(app, story);
  await app.ok("voice_approve", {
    episodeId,
    recordings: parts.map(({ key, recording }) => ({ key, recordingId: recording?.id })),
  });
};

export const videoOf = (app: TestApp, { episodeId }: Story): Promise<VideoStatus> =>
  app.settle<VideoStatus>("video_status", ({ job }) => job.state === "making", { episodeId });

export const makeVideo = async (app: TestApp, story: Story): Promise<string> => {
  await approvePictures(app, story);
  await approveVoice(app, story);
  await app.ok("video_make", { episodeId: story.episodeId });
  const { video } = await videoOf(app, story);
  return video?.key ?? "";
};

/** What publish_schedule takes to post on YouTube tomorrow, with a chosen channel. */
export const readyToSchedule = async (app: TestApp, story: Story) => {
  const videoKey = await makeVideo(app, story);
  await app.ok("publish_chooseChannels", { channelIds: ["yt"], projectId: story.projectId });
  const time = new Date(Date.now() + 86_400_000).toISOString();
  return {
    channels: [{ channelId: "yt", time }],
    coverMs: 0,
    episodeId: story.episodeId,
    language: "en",
    text: TEXT,
    videoKey,
  };
};
