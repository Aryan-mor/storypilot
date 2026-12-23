<img src="packages/ui/assets/icon.svg" alt="" width="96" />

# StoryPilot

A desktop studio for story channels on Instagram and YouTube: from the first idea to a finished video,
its publishing and its comments. Text and pictures are made in your own Gemini and Google Flow tabs
through a Chrome extension, without an API key. Only the voice
needs one, and you choose the service: Google AI Studio, Google Vertex AI, OpenRouter, OpenAI, or any
service with an OpenAI-style speech address.

**Status: early.** You can create projects, let your own agent work with them through MCP, pair the
Chrome extension, and connect and try a voice service. The extension can prepare one picture in Flow, which you start by pressing its button there. The other features are not built. See the [design](docs/plans/2026-12-23-storypilot-design.md) for the plan,
the open questions and the risks.

## Run it

Needs Node 24+ and pnpm.

```sh
pnpm install
pnpm dev
```

The first run downloads Electron.

To install it on Windows instead, run `pnpm --filter @apps/desktop build:installer` and open
`apps/desktop/release/StoryPilot-Setup-<version>.exe`. It installs for the current user, without
administrator rights. The installer is not signed yet, so Windows may warn when you download it from
somewhere else. The installed app and `pnpm dev` share the same data, so close one before you start
the other.

To add the extension to Chrome:

1. Run `pnpm --filter @apps/extension build`.
2. Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick
   `apps/extension/dist`.
   After a new build, press the reload button of the extension there.
3. In StoryPilot, open **Connections** and choose **Pair extension**. Type the code in the extension.

To connect an agent, open **Connections**, turn on **Your own agent** and copy the setup. It works
while StoryPilot is open. The copied text contains a key, so keep it private.

## Layout

| Path                | What                                                               |
| ------------------- | ------------------------------------------------------------------ |
| `apps/desktop`      | Electron app: main process, preload script, React UI               |
| `apps/extension`    | Chrome extension: the connection to the app and pictures in Flow   |
| `packages/core`     | Commands the app can run, and the server the extension connects to |
| `packages/db`       | SQLite tables, queries and migrations                              |
| `packages/mcp`      | MCP server that offers every command to the user's agent           |
| `packages/protocol` | Messages between the app and the extension                         |
| `packages/ui`       | shadcn/ui components, the theme and the icon                       |
| `packages/voice`    | Speech through the voice service the user chose                    |
| `packages/render`   | Vertical video with subtitles and a vote card, made with ffmpeg    |
| `docs`              | Design and coding rules                                            |

## Checks

```sh
pnpm lint          # 0 warnings allowed
pnpm check-types
pnpm test
pnpm build
pnpm format:check
```

## Credits

- Components in `packages/ui` come from [shadcn-admin](https://github.com/satnaing/shadcn-admin)
  (MIT, [license](packages/ui/LICENSE-shadcn-admin)), with changes.
- The subtitle font is [Vazirmatn](https://github.com/rastikerdar/vazirmatn)
  (SIL Open Font License, [license](packages/render/assets/fonts/OFL-Vazirmatn.txt)).
- The setup and coding rules come from
  [ts-clean-starter](https://github.com/Aryan-mor/ts-clean-starter).
