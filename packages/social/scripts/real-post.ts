/**
 * One real post through Postiz, to see that the cover frame and the AI label arrive. YouTube gets
 * it unlisted, Instagram has only public. Run by the owner of the channels:
 *
 * POSTIZ_API_KEY=... pnpm --filter @packages/social real-post <address> <video.mp4> <channel id>...
 *
 * An empty address ("") is Postiz Cloud. Without channel ids it only lists the channels.
 */
import { randomUUID } from "node:crypto";
import { createPostizClient } from "../src/postiz";

const POST_AFTER_MS = 2 * 60_000;
const COVER_MS = 2000;
const DAY_MS = 86_400_000;

const [address = "", video, ...channelIds] = process.argv.slice(2);
const key = process.env.POSTIZ_API_KEY;
if (!key) {
  throw new Error("Set POSTIZ_API_KEY");
}
const client = createPostizClient({ address, key });
const channels = await client.channels();

if (!video || channelIds.length === 0) {
  process.stdout.write(
    `${channels.map(({ id, name, platform }) => `${id}  ${platform}  ${name}`).join("\n")}\n`,
  );
} else {
  const media = await client.upload(video, AbortSignal.timeout(600_000));
  const time = new Date(Date.now() + POST_AFTER_MS);
  const uploadId = randomUUID();
  for (const channelId of channelIds) {
    const channel = channels.find(({ id }) => id === channelId);
    if (!channel) {
      throw new Error(`No Instagram or YouTube channel has the id ${channelId}`);
    }
    const id = await client.create({
      channel,
      content: "A test post from StoryPilot. #test",
      coverMs: COVER_MS,
      media,
      tags: ["test"],
      time,
      title: "StoryPilot test",
      uploadId,
      visibility: "unlisted",
    });
    process.stdout.write(`${channel.name}: post ${id} at ${time.toISOString()}\n`);
  }
  // The app relies on this: after a lost answer, a post is found by its channel and upload.
  for (const post of await client.posts(
    new Date(time.getTime() - DAY_MS),
    new Date(time.getTime() + DAY_MS),
  )) {
    if (channelIds.includes(post.channelId)) {
      const mark =
        post.upload === uploadId ? "found by its upload" : `upload is ${String(post.upload)}`;
      process.stdout.write(`${post.id}: ${post.state}, ${mark}, ${post.link ?? "no link yet"}\n`);
    }
  }
}
