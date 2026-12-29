// A StoryPilot plugin that makes a plain colour picture. Copy it and replace `draw`.
import { readFileSync, writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";

/** StoryPilot starts the plugin in a new folder that holds the request. */
const request = JSON.parse(readFileSync("request.json", "utf8"));
/** What the user saved on the plugin's page, by the keys in plugin.json. */
const settings = JSON.parse(process.env.STORYPILOT_SETTINGS ?? "{}");
const COLOURS = { Blue: [70, 90, 160], Green: [60, 130, 90], Red: [165, 70, 70] };

/** One part of a PNG file: length, name, data and checksum. */
const chunk = (name, data) => {
  const body = Buffer.concat([Buffer.from(name, "ascii"), data]);
  const part = Buffer.alloc(body.length + 8);
  part.writeUInt32BE(data.length, 0);
  body.copy(part, 4);
  part.writeUInt32BE(crc32(body), body.length + 4);
  return part;
};

const draw = (width, height, [red, green, blue]) => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bits for each colour
  header[9] = 2; // red, green and blue
  // Each row starts with 0: "not filtered".
  const row = Buffer.from([0, ...Array.from({ length: width }, () => [red, green, blue]).flat()]);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

// "9:16" becomes 180 x 320.
const [across, down] = request.shape.split(":").map(Number);
const scale = 320 / Math.max(across, down);
const colour = COLOURS[settings.colour] ?? COLOURS.Blue;
writeFileSync("picture.png", draw(across * scale, down * scale, colour));
