# Chrome page and plugin settings

Built on 2026-12-29.

**Changed on 2026-12-30:** the Chrome page and the Local API are gone. tabgate is connected under
**Connections > Services**, and its own page does the pairing, see [StoryPilot and tabgate](../tabgate.md).
The plugin settings stay as described.

## Why

The Connections page had nine cards under each other, and it started with the pairing of the
extension. Since the extension became [tabgate](https://github.com/Aryan-mor/tabgate), pairing it is its
own subject. Plugins had no way to ask the user for anything.

## Choices

1. **Chosen.** A built-in Chrome page, two tabs on Connections, and settings that a plugin declares in
   `plugin.json`, drawn by StoryPilot.
2. Plugins with their own pages and a program that keeps running, with Chrome as the first one. Much
   larger, and it would let a plugin's code into the window.
3. Only tabs on Connections, with Chrome as one of them.

## What it is

- **Chrome** in the menu: pairing, Google accounts and the Local API.
- **Connections:** "Services" (services, who does what, the test picture and voice) and "Agents" (MCP).
- **Plugins** in the menu: one page for each installed plugin that has `settings`. The rules of the
  fields are in [plugins](../plugins.md#settings).

## Decisions

- Three field types: text, secret and choice. No buttons or pages of a plugin's own.
- The values are saved encrypted in their own file, `plugin-settings.bin`. A new key in
  `services.bin` would make the saved file unreadable.
- The script gets them in `STORYPILOT_SETTINGS`, so that no key is written into the job folder.
- A secret never reaches the UI. A new version keeps a value only when the key and the type are the
  same, so that a secret cannot turn into a text that is shown.
- Removing a plugin deletes its values. Saving them is not a command, because they hold keys.

## Not built

- Plugins that keep running, or that add code to the Chrome extension.
