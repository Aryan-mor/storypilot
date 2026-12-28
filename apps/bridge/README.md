# tabgate

Use Google Gemini and Flow from your own programs, the way you use the OpenAI API. tabgate is a small
program that runs on your computer. A Chrome extension does the work by hand in your own Gemini and
Flow tabs.

**Read this first.** tabgate works in your own Google account, without an API key from Google. It
presses a button that Flow wants a person to press, and Google may restrict an account that uses
automation. The pages can change at any time, and then tabgate fails until it is updated.

## What you need

- Node 24 or later and pnpm.
- Chrome, signed in to Gemini and Flow, with both pages in English.
- A safe place for secrets: the Windows Credential Manager, the macOS Keychain or a Linux secret
  service such as GNOME Keyring. Without one tabgate does not start. So far it was only tried on
  Windows.

## Run it

From the top of the repository:

```sh
pnpm install
pnpm --filter @apps/extension build
pnpm --filter @apps/bridge build
node apps/bridge/dist/tabgate.js
```

Then add the extension to Chrome: open `chrome://extensions`, turn on **Developer mode**, choose
**Load unpacked** and pick `apps/extension/dist`. The extension and its messages still carry the name
StoryPilot, the app it comes from. Type `pair` into tabgate and enter the code in the popup of the extension.

Type `setup` to see the address, the key and a Python example. tabgate has to stay open, with Chrome,
while your program uses it.

## Commands

You type them into the running tabgate. Without a terminal it serves programs but takes no commands.

| Command                | What it does                                                              |
| ---------------------- | ------------------------------------------------------------------------- |
| `status`               | Shows what runs now, how many wait and any warning                        |
| `pair`, `unpair`       | Gives a pairing code, or forgets the extension                            |
| `setup`                | Shows what a program needs. **It contains the key**                       |
| `new key`              | Locks out programs that have the old key                                  |
| `stop`                 | Stops the request that runs now                                           |
| `unlock flow`/`gemini` | Lifts a warning, after you looked at the site                             |
| `accounts <emails>`    | The Google accounts to use, in order. `accounts all` allows every account |
| `quit`                 | Closes tabgate. The key and the pairing stay                              |

## Good to know

- Ask Gemini for the answer in one code block. Only the longest code block comes back.
- One request runs at a time. Give your program a timeout of 30 minutes and no repeats.
- When Google warns about limits or unusual activity, all work on that site stops until you look at
  the site and type `unlock`.
- The extension connects to one program at a time, on port 47650. StoryPilot uses the same one, so
  close StoryPilot first. Moving from one to the other needs a new pairing code.
- The key and the pairing secret are in the keychain of your system. Any program that runs as you can
  read them there. Ids of chats, hashes of messages and your list of accounts are in
  `%APPDATA%\tabgate` (Windows), `~/Library/Application Support/tabgate` (macOS) or
  `~/.config/tabgate` (Linux). The text of messages is not saved.

## License

[MIT](LICENSE).
