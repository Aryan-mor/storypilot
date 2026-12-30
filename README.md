<img src="packages/ui/assets/icon.svg" alt="" width="96" />

# StoryPilot

A desktop studio for story channels on Instagram and YouTube: from the first idea to a finished video,
its publishing and its comments. Without any setup, scripts and pictures are made in your own Gemini
and Google Flow tabs through a Chrome extension, without an API key. You can add services and choose
one for chat, pictures and voice: Google AI Studio, Google Vertex AI, OpenRouter, OpenAI, any
OpenAI-style address, a command line program or an installed [plugin](docs/plugins.md) (the last two
not for voice). Voice always needs a service.

**Status: early.** You can create projects, let your own agent work with them through MCP, pair the
Chrome extension, add services, install plugins and choose who does what, and take an episode from its characters and script to its pictures and recorded voice, and make the finished video. Publishing and comments are not built. See the [design](docs/plans/2026-12-23-storypilot-design.md) for the plan,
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

To add the extension to Chrome:

1. Run `pnpm --filter @apps/extension build`. The extension is [tabgate](vendor/tabgate/README.md)'s.
2. Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick
   `vendor/tabgate/apps/extension/dist`. Remove an older StoryPilot extension if you have one.
   After a new build, press the reload button of the extension there.
3. In StoryPilot, open **Chrome** and choose **Pair extension**. Type the code in the extension.

To connect an agent, open **Connections**, choose **Agents**, turn on **Your own agent** and copy the
setup. It works while StoryPilot is open. The copied text contains a key, so keep it private. On
**Connections**, **Test** checks a service without saving. An agent can do the same with
`connections_list` and `connections_test`; see [testing a connection](docs/connection-test.md).

Your own programs can also use Gemini and Flow the way they use the OpenAI API: turn on **Local API**
on the **Chrome** page and copy the setup. It works while StoryPilot and Chrome are open, one request at a
time, in your own Google account. It presses Flow's button for you, and Google may restrict an account
that uses automation. [tabgate](vendor/tabgate/apps/bridge/README.md) offers the same without StoryPilot.

## Layout

| Path                | What                                                                            |
| ------------------- | ------------------------------------------------------------------------------- |
| `apps/desktop`      | Electron app: main process, preload script, React UI                            |
| `vendor/tabgate`    | The Chrome extension, the connection to it and the tabgate program              |
| `packages/core`     | Commands the app can run                                                        |
| `packages/db`       | SQLite tables, queries and migrations                                           |
| `packages/mcp`      | MCP server that offers every command, and connection tests, to the user's agent |
| `packages/ui`       | shadcn/ui components, the theme and the icon                                    |
| `packages/voice`    | Speech through the voice service the user chose                                 |
| `packages/services` | Saved services and plugins, and pictures and answers from them                  |
| `examples/plugins`  | A small plugin to copy from                                                     |
| `packages/render`   | Vertical video with subtitles and a vote card, made with ffmpeg                 |
| `docs`              | Design and coding rules                                                         |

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
