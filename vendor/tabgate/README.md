# tabgate

Use Google Gemini and Flow from your own programs, the way you use the OpenAI API. A small program on
your computer serves the API, and a Chrome extension does the work by hand in your own Gemini and
Flow tabs.

**Read this first.** tabgate works in your own Google account, without an API key from Google. The
extension presses a button that Flow wants a person to press (through `chrome.debugger`), and Google
may restrict an account that uses automation. The pages can change at any time, and then tabgate fails
until it is updated. It is not affiliated with Google.

**Status:** early. It is tested with stand-ins for Gemini and Flow, and was not yet tried as a whole on
the real pages. It was only run on Windows.

## Start

You need Node 24 or later, pnpm, Chrome signed in to Gemini and Flow with both pages in English, and a
safe place for secrets (Windows Credential Manager, macOS Keychain or a Linux secret service).

```sh
pnpm install
pnpm build
node apps/bridge/dist/tabgate.js
```

1. In Chrome, open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and pick
   `apps/extension/dist`.
2. Type `pair` into tabgate and enter the code in the popup of the extension.
3. Type `setup` to see the address, the key and a Python example.

The commands of the program are in [apps/bridge/README.md](apps/bridge/README.md).

## The API

The address is `http://127.0.0.1:47652/v1`, and each request needs the key from `setup`. The models
are `gemini-web` and `flow-image`.

| Request                       | What happens                                                        |
| ----------------------------- | ------------------------------------------------------------------- |
| `GET /v1/models`              | Lists the two models                                                |
| `POST /v1/chat/completions`   | Sends a message to Gemini, and continues a chat that it knows       |
| `POST /v1/responses`          | The same, with `previous_response_id` or `conversation`             |
| `POST /v1/conversations`      | Makes a conversation, or takes over a chat (`metadata.gemini_chat`) |
| `GET /v1/conversations/{id}`  | Returns it, with the address of the chat                            |
| `POST /v1/images/generations` | Makes a picture in Flow                                             |
| `POST /v1/images/edits`       | The same with one to five reference pictures                        |

- **Ask for one code block.** The answer is the longest code block of what Gemini wrote. An answer
  without one is an error.
- **One request runs at a time.** A picture can take minutes. Give your program a timeout of 30 minutes
  and no repeats.
- **Streaming** works for chat. The text comes in one piece at the end.
- **Pictures:** `size` becomes the nearest of 9:16, 16:9 and 1:1, and the result is always `b64_json`.
- **Refused:** tools, `n` above 1, JSON schemas, pictures or files inside a chat message, masks and
  web addresses of input pictures. Settings that the pages do not have, such as `temperature`, are
  ignored.
- **Warnings:** when Google warns about limits or unusual activity, all work on that site stops until
  you look at the site and type `unlock` into tabgate.

It listens only on your computer and refuses requests of websites.

## What is here

| Folder              | What it is                                                          |
| ------------------- | ------------------------------------------------------------------- |
| `apps/bridge`       | tabgate, the program in your terminal                               |
| `apps/extension`    | The Chrome extension                                                |
| `packages/bridge`   | The connection to the extension, the jobs and the API, for any host |
| `packages/protocol` | The messages between the extension and the program                  |

tabgate comes from StoryPilot, a desktop app whose extension speaks the same protocol. Both use port
47650, so run only one of the two programs and turn on only one of the two extensions.

## License

[MIT](LICENSE). The popup uses components of [shadcn/ui](apps/extension/LICENSE-shadcn) that came through
[shadcn-admin](apps/extension/LICENSE-shadcn-admin), under their own MIT notices.
