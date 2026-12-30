# Plugins and command lines

A plugin is a folder with a script that makes pictures, answers chat requests, or both. StoryPilot
runs the script once for each job. The script reads a request from a file, writes the result to a
file and ends.

The example [`examples/plugins/placeholder`](../examples/plugins/placeholder) makes a plain colour
picture. Copy it and replace its `draw` function.

**A plugin has full rights.** It can do everything you can on your computer: read your files, use the
internet, start programs and spend money with keys it finds. Install only what you trust.

## The folder

```
my-plugin/
├── plugin.json
└── index.mjs
```

```json
{
  "id": "my-plugin",
  "name": "My plugin",
  "version": "1.0.0",
  "makes": ["picture", "chat"],
  "main": "index.mjs"
}
```

| Field      | Rule                                                                       |
| ---------- | -------------------------------------------------------------------------- |
| `id`       | Up to 40 lower-case letters, digits and dashes. It does not start with `-` |
| `name`     | 1 to 60 characters on one line                                             |
| `version`  | 1 to 20 characters on one line                                             |
| `makes`    | `"picture"`, `"chat"` or both                                              |
| `main`     | A `.js`, `.mjs` or `.cjs` file inside the folder                           |
| `settings` | Optional. What to ask the user for, see [Settings](#settings)              |

The script runs with the Node that is inside StoryPilot (Node 24), so users do not need Node. Name it
`.mjs` to use `import`, or `.cjs` to use `require`. The folder may hold other files and a
`node_modules` folder, but no links. pnpm makes links, so install dependencies with npm or bundle
them.

## The request

The script starts in a new, empty folder, so read and write with plain file names. The folder holds
`request.json`. Find your own files with `import.meta.dirname` (`__dirname` in a `.cjs` file). Standard input is empty.

A picture:

```json
{
  "version": 1,
  "work": "picture",
  "prompt": "A red boat on a quiet lake",
  "shape": "9:16",
  "size": "2k",
  "references": ["reference-1.png"]
}
```

- `shape` is `9:16`, `16:9` or `1:1`. `size` is `2k` or `1k`.
- `references` are pictures in the same folder, in order. The list can be empty.
- Write `picture.png`, `picture.jpg` or `picture.webp`, at most 30 MB.

A chat request:

```json
{
  "version": 1,
  "work": "chat",
  "messages": [
    { "role": "user", "text": "Write a script..." },
    { "role": "assistant", "text": "..." },
    { "role": "user", "text": "Check it..." }
  ]
}
```

- Answer the last message. The messages before it are the same job, because StoryPilot keeps no
  conversation.
- Write `answer.txt`, or print the answer. At most 200,000 characters.
- Keep what the request asks for. A script request asks for one code block.

## How it ends

- End with code 0. With another code, StoryPilot shows the last part of what you wrote to stderr, so
  end it with a sentence that a user understands.
- A job has 10 minutes. After that, and when the user presses Stop or closes the app, the script is
  ended with everything it started.
- StoryPilot does not try again by itself.
- The job folder is deleted afterwards. Keep nothing there.

## Settings

A plugin with `settings` gets its own page in the menu, with its name, and StoryPilot draws the form.

```json
{
  "settings": [
    { "key": "apiKey", "label": "API key", "type": "secret", "hint": "From your account page" },
    { "key": "address", "label": "Address", "type": "text" },
    { "key": "style", "label": "Style", "type": "choice", "options": ["Photo", "Drawing"] }
  ]
}
```

| Field     | Rule                                                                                  |
| --------- | ------------------------------------------------------------------------------------- |
| `key`     | A letter, then up to 39 letters, digits or `_`. No two alike                          |
| `label`   | 1 to 60 characters on one line                                                        |
| `type`    | `"text"`, `"secret"` or `"choice"`                                                    |
| `options` | For a choice: 1 to 20 different texts, up to 100 characters. The first is the default |
| `hint`    | Optional, up to 200 characters on one line                                            |

At most 10 settings. A value is one line of up to 1,000 characters.

The script reads the values from the variable `STORYPILOT_SETTINGS`, a JSON object by key. A field
that the user left empty is not in it, and a choice is always there. They are not in `request.json`,
so that no key is written to the job folder.

```js
const settings = JSON.parse(process.env.STORYPILOT_SETTINGS ?? "{}");
```

A program that your script starts gets the variable too. Delete it from that program's environment
if it must not see your keys.

StoryPilot encrypts the values. A secret is never shown again. Installing a new version keeps the
value of each field whose `key` and `type` stay the same, and removing the plugin deletes them all.
There are no buttons or pages of your own: a plugin cannot draw anything in StoryPilot.

## Install and replace

Open **Connections**, choose **Install plugin**, pick the folder and agree. StoryPilot copies it, so a
later change in your folder does nothing until you install it again. The same `id` replaces the
installed one. Then choose it under **Who does what**. A folder that cannot be read later is left out
of the list. **Test** on the plugin checks that its files are still there. It does not run the plugin.

## Calling another program

StoryPilot sets `ELECTRON_RUN_AS_NODE`, and what you start gets it too. Remove it before you start a
program that is built with Electron.

On Windows, a command installed with npm is a `.cmd` file, so it needs a shell, and it usually needs
Node on the computer. Give the prompt on standard input, never as part of the command line, so that a
story cannot run commands.

```js
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const { messages } = JSON.parse(readFileSync("request.json", "utf8"));
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

// Replace `some-cli` with your program and its own options. Never add the prompt here.
const result = spawnSync("some-cli", {
  encoding: "utf8",
  env,
  input: messages.map(({ role, text }) => `${role}:\n${text}`).join("\n\n"),
  maxBuffer: 10 * 1024 * 1024,
  shell: true,
});
if (result.status !== 0) {
  process.stderr.write(result.stderr || "some-cli did not run.");
  process.exit(1);
}
writeFileSync("answer.txt", result.stdout);
```

Do not start it detached, or Stop cannot end it.

## What a plugin cannot do

- It cannot add code to the Chrome extension, so it cannot use a website in your Chrome tabs.
- It cannot speak. Voice comes from a service.

## Command line

A program does not need to be a plugin. Choose **Add service**, type **Command line**, and enter a
command on one line. StoryPilot runs it through the shell in the job folder, with the same rules.

- The request is also on standard input, as plain text with the name of the file to write. The
  `request.json` file is there too.
- For chat, what the command prints is the answer when there is no `answer.txt`.

So a coding agent works if it can read its prompt from standard input, run without asking questions
and end by itself. To make pictures it must also be able to write a picture file. Look up the options
for that in its own documentation, and try the command in a terminal first:

```sh
echo "Say hello" | your-command
```

The command can do everything you can, and a coding agent may act on text in your story. Give it as
few permissions as its options allow.
