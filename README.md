<img src="packages/ui/assets/icon.svg" alt="" width="96" />

# StoryPilot

A desktop studio for story channels on Instagram and YouTube: from the first idea to a finished video,
its publishing and its comments. Without an API key, scripts and pictures are made in your own Gemini
and Google Flow tabs, through the separate program [tabgate](https://github.com/Aryan-mor/tabgate). You
can add services and choose one for chat, pictures and voice: Google AI Studio, Google Vertex AI,
OpenRouter, OpenAI, any OpenAI-style address, a command line program or an installed
[plugin](docs/plugins.md) (the last two not for voice). Voice always needs a service.

**Status: early.** You can create projects, let your own agent work with them through MCP, connect
tabgate, add services, install plugins and choose who does what, and take an episode from its characters and script to its pictures and recorded voice, and make the finished video. Publishing and comments are not built. See the [design](docs/plans/2026-12-23-storypilot-design.md) for the plan,
the open questions and the risks.

## Run it

Needs Node 24+ and pnpm. To make videos, [ffmpeg](https://ffmpeg.org/download.html) has to be on the
`PATH`, also for the installed app.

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

Gemini and Google Flow are used through [tabgate](https://github.com/Aryan-mor/tabgate), a separate
program that works in your own Chrome. Install it, open **Connections** in StoryPilot, choose **Connect**
and allow it in tabgate. tabgate's own page explains how to pair its Chrome extension. When Google shows a
warning, only you can lift it, with a click on tabgate's page. Google may restrict an account that uses
automation. [StoryPilot and tabgate](docs/tabgate.md) says how to connect, move from an earlier version and
go back.

To connect an agent, open **Connections**, choose **Agents**, turn on **Your own agent** and copy the
setup. It works while StoryPilot is open. The copied text contains a key, so keep it private.

## Layout

| Path                | What                                                                        |
| ------------------- | --------------------------------------------------------------------------- |
| `apps/desktop`      | Electron app: main process, preload script, React UI                        |
| `packages/core`     | Commands the app can run                                                    |
| `packages/db`       | SQLite tables, queries and migrations                                       |
| `packages/mcp`      | MCP server that offers every command and the app's jobs to the user's agent |
| `packages/ui`       | shadcn/ui components, the theme and the icon                                |
| `packages/voice`    | Speech through the voice service the user chose                             |
| `packages/services` | Saved services and plugins, their pictures and answers, the tabgate client  |
| `packages/pictures` | Picture types and limits that every service shares                          |
| `examples/plugins`  | A small plugin to copy from                                                 |
| `packages/render`   | Vertical video with subtitles and a vote card, made with ffmpeg             |
| `packages/faces`    | Finds faces on this computer and tells the characters apart                 |
| `docs`              | Design and coding rules                                                     |

See [Episode length](docs/episode-length.md) for the per-story minimum and maximum and their MCP tools.

With **Follow the speaker** on (a switch on the story's page), the camera of a video made from
pictures flies to the face of whoever is speaking. Faces are found on this computer and told apart by
the characters' sheets. It does not work on every drawing or on a face seen from the side; such a
shot moves as usual.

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
- Faces are found with [face-api](https://github.com/vladmandic/face-api) (MIT) and its models, on
  [TensorFlow.js](https://github.com/tensorflow/tfjs) (Apache-2.0).
- The subtitle font is [Vazirmatn](https://github.com/rastikerdar/vazirmatn)
  (SIL Open Font License, [license](packages/render/assets/fonts/OFL-Vazirmatn.txt)).
- The setup and coding rules come from
  [ts-clean-starter](https://github.com/Aryan-mor/ts-clean-starter).
