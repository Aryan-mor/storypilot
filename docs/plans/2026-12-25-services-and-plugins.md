# Services and plugins

Date: 2026-12-25. Parts 1 to 4 of [Order of work](#order-of-work) are built. The review and end-to-end run are not done. See [Limits](#limits).

Decided by the owner:

- Google Flow becomes one plugin among others. Pictures can also come from an API, a command line program or an installed plugin.
- The user adds as many services as they want, and chooses one of them for each kind of work: chat, pictures and voice.

This replaces `2026-12-25-picture-plugins.md`, which covered only pictures.

## The idea

```
Services (many)                         Work (one choice each)
├── Gemini in Chrome   built in         Chat      -> service + model
├── Google Flow        built in         Pictures  -> service + model
├── "My Google key"    API key          Voice     -> service + model + voice
├── "OpenRouter"       API key
├── "Codex"            command
└── "Placeholder"      installed plugin
```

A service is saved once, with a name and its key. The same one can do several kinds of work, and there can be two of the same type, such as two OpenAI keys. The rest of the app (queue, sheets, shots, script, approvals) does not know which one is used.

| Service                            | Chat              | Pictures          | Voice |
| ---------------------------------- | ----------------- | ----------------- | ----- |
| Gemini in Chrome (built in)        | Yes               | No                | No    |
| Google Flow in Chrome (built in)   | No                | Yes               | No    |
| Google AI Studio, Google Vertex AI | Yes               | Yes               | Yes   |
| OpenAI (the API behind ChatGPT)    | Yes               | Yes               | Yes   |
| OpenRouter                         | Yes               | Yes               | Yes   |
| Other OpenAI-style address         | Yes               | Yes               | Yes   |
| Command line                       | Yes               | Yes               | No    |
| Installed plugin                   | If `makes` has it | If `makes` has it | No    |

At first, chat uses Gemini in Chrome and pictures use Flow, so nothing changes for who does nothing. Voice has no choice until the user makes one. A voice service that was saved before becomes a service with that choice, and its old file is removed only after the new one is saved.

## Decisions

- **Saved encrypted**, all in one store with Electron's `safeStorage`. The UI never gets a key. When a service is edited, an empty key field keeps the saved key only while its type and address stay the same.
- **Not a command.** Adding, choosing, installing and removing are not offered to agents, because a plugin runs code and a service costs money. Testing a saved connection is a separate read-only MCP tool, see [testing a connection](../connection-test.md).
- **Nothing is retried by itself**, also not by the AI SDK (`maxRetries: 0`), because each try can cost money.
- **Only Chrome can lock.** A warning from Flow or Gemini still stops that work until the user looked. Any other failure is only shown, and the picture queue pauses as before.
- **Stop really stops.** It cancels the request or ends the program with everything it started. Closing the app does the same.
- **A choice counts from the next job.** The check of a script goes to the same service as the script.
- **Deleting a chosen service** puts chat and pictures back to Chrome, and leaves voice without a choice. The question before says so.

## Parts

1. **`packages/core`.** `picture-maker.ts` and `chat-writer.ts` keep what is the same for all: one job at a time, the state, saving, the warning lock. A `PictureSource` or `ChatSource` does the work. The Chrome parts move to `flow-source.ts` and `gemini-source.ts`.
2. **`packages/services`** (new, no Electron). The types of services, their settings, `makePicture`, `writeAnswer`, the job folder for commands and plugins, and the plugin manifest. What `packages/voice` has for Vertex keys and private addresses moves here, and voice uses it.
3. **`apps/desktop/src/main/services`.** The store, the move of the old voice settings, the channels, the folder dialog and the question before an install.
4. **UI.** Two cards on the Connections page: "Services" (list, add, edit, delete, install) and "Who does what" (one row for each kind of work). The Voice card keeps only its sample. Texts elsewhere say "Flow" or "Gemini" only where nothing else can be meant.
5. **`examples/plugins/placeholder`** to copy from, and `docs/plugins.md` for authors.

## Chat without Chrome

The app sends a script request, and then a second message that asks to check the script. That message relies on the conversation. Gemini has it in its chat. Every other service gets the messages before with each request, for this one job. The app saves no conversation, because each new request already explains the whole story.

The answer has to be one code block. The Chrome extension takes it out of the page, and the app does it for the others. An answer that was cut off by the length limit of the model is a failure.

## The job folder

A command and an installed plugin work the same way. For each job the app makes an empty temporary folder and starts the program in it. There is always a `request.json`:

| Work    | `request.json`                                                        | The program writes                             |
| ------- | --------------------------------------------------------------------- | ---------------------------------------------- |
| Picture | `version`, `work: "picture"`, `prompt`, `shape`, `size`, `references` | `picture.png`, `picture.jpg` or `picture.webp` |
| Chat    | `version`, `work: "chat"`, `messages` (`role` and `text`)             | `answer.txt`                                   |

- `references` are file names in the folder, such as `reference-1.png`, in order.
- The program ends with code 0. With another code, the end of what it wrote to stderr is shown to the user.
- It has 10 minutes. The folder is deleted afterwards.

**A command** also gets the request as plain text on its standard input, with the name of the file to write. So a coding agent that reads its prompt there can be used without a plugin. For chat, what it prints is the answer when there is no `answer.txt`. The request never becomes part of the command line, so a story cannot run commands there.

**An installed plugin** is a folder with `plugin.json`:

```json
{
  "id": "placeholder",
  "name": "Placeholder",
  "version": "1.0.0",
  "makes": ["picture"],
  "main": "index.mjs"
}
```

Its script runs with the Node inside Electron, so the user does not need Node. Installing copies the folder into the app's data, after a question that says that a plugin can do everything the user can. Installing the same id again replaces it.

## Limits

- Tried in the running app with a local stand-in service, small test scripts and the example plugin. The example plugin also ran in a packaged build. Not tried with real keys or a real coding agent.
- A plugin folder cannot contain links, so dependencies installed with pnpm do not work.
- A plugin or command that the app ends when it quits can leave its temporary folder behind.
- A picture request to a service can give up after about five minutes, before the 10 minutes, because it is not streamed.
- A saved file of services that cannot be read is copied to `services.unreadable.bin` before a save can replace it. Only the latest copy is kept, and nothing in the app restores it.

## Later, not in this step

- **Voice from a command or plugin.** The voice step is built (2026-12-26). A program would need to get the lines with their voices and styles, and write one sound file or more.
- **A choice for each project.** The choice is for the whole app.
- **A form for a plugin's own settings.** A plugin can read its own file or an environment variable. Built later: [Chrome page and plugin settings](2026-12-29-chrome-page-and-plugin-settings.md).
- **A list of plugins to download**, updates and signatures.
- **A plugin that adds a website to the Chrome extension.** Chrome Web Store rules forbid code that is loaded later, so a ChatGPT page needs an adapter inside the extension, or a plugin with its own browser.

## Order of work

1. Pictures: the `PictureSource` seam with Flow behind it. Nothing changes for the user.
2. Chat: the `ChatSource` seam with Gemini behind it. Nothing changes for the user.
3. `packages/services`, the store, and both cards.
4. Installed plugins, the example and the guide.
5. Review, then the end-to-end scripts for Flow and Gemini, a local stand-in for a service, and the example plugin in the built app.
