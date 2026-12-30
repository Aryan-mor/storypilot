# AGENTS.md

Rules for AI coding agents in this project. pnpm + TypeScript (strict, ESM) + ESLint + Prettier.

## Commands

`pnpm lint` (0 warnings allowed) · `pnpm lint:fix` · `pnpm check-types` · `pnpm format` ·
`pnpm format:check` · `pnpm test` · `pnpm build`. Use pnpm, never npm or yarn. Monorepo: `pnpm --filter <name> add <pkg>`.

## Before you finish

`pnpm lint`, `pnpm check-types` and `pnpm format:check` must pass; build too if you touched
build config. Never say "done" before. Never fix a failure by weakening a lint rule or a
tsconfig option.

## Read when it applies

- Adding a file or helper, moving code, refactoring: [docs/rules/structure.md](docs/rules/structure.md)
- Fixing an error or failing build: [docs/rules/debugging.md](docs/rules/debugging.md)

## Finding code

If `graphify-out/graph.json` exists, ask the graph before you grep or read many files:
`graphify query "<question>"`, `graphify explain "<name>"`, `graphify path "<a>" "<b>"`.
After changing code, run `graphify update .`.

## Code

- ESLint enforces the basics (no `any`, `===`, `??`, no floating promises, exhaustive
  `switch`, no `console.log`). Run `pnpm lint` instead of guessing.
- Small functions with one job, early returns, arrow functions, named exports.
- Imports: with NodeNext, relative imports end in `.js`. No barrel `index.ts` files (circular imports give `undefined` at runtime). Type-only
  imports use `type`. Do not sort imports by hand; `pnpm lint:fix` does it.
- Types: branded ids and units (`UserId`, `Cents`) are Zod 4 schemas with `.brand`; infer the
  type with `z.infer`. Use top-level formats (`z.uuid().brand<"UserId">()`, not deprecated
  `z.string().uuid()`). Units follow the same pattern
  (`z.number().int().nonnegative().brand<"Cents">()`). Parse at the system boundary (API, DB,
  user input) with `.parse` or `.safeParse`. At the database, use a Drizzle `customType`: `toDriver` calls the schema's `.parse`
  (validate on write); `fromDriver` only brands, with a single `as` allowed only there,
  because DB constraints already guarantee the shape, and parse would add per-row cost
  and fail a whole query on a legacy row. Do not use `$type` alone. Keep the SQL type
  (`uuid`, `text`, `bigint`) unchanged so no migration is needed. `customType` has no
  `defaultRandom()`: use `.default(sql`gen_random_uuid()`)`. No manual brand helpers, and
  no `as` casts for brands except that `fromDriver`. `noUncheckedIndexedAccess` is on. No `enum` or `namespace`: use unions and `as const`.
- Never disable a lint rule without a reason:
  `// eslint-disable-next-line <rule> -- <why>`. No file-wide disables.

## Comments

- Default: none. Names and small functions explain the code.
- Write one only for something non-obvious (tricky logic, a hidden reason, a security caveat),
  in one or two lines, explaining why, never restating the name or the code.
- Above functions, exports, types and properties use JSDoc (`/** */`), never `//`.
  `//` is only for `TODO` / `TODO!` / `FIXME` and short notes inside a function body.
- A simple function, type or constant gets none: rename instead. Do not mention plans or
  "Part 7".

## Git

Conventional Commits (`feat:`, `fix:`, `refactor:`, `chore:`, ...). Hooks run ESLint and
Prettier on staged files; never use `--no-verify`. Commit `pnpm-lock.yaml` with dependency
changes.

## Project-specific rules

- **What we build and why:** [docs/plans/2026-12-23-storypilot-design.md](docs/plans/2026-12-23-storypilot-design.md).
- **Language.** All code, UI text, docs and commits are in English.
- **Packages.** `apps/desktop`: Electron app. `packages/core`:
  commands, without Electron. `packages/db`: SQLite tables and queries. `packages/pictures`: picture types
  and limits that every service shares.
  `packages/mcp`: offers the commands and the app's jobs to agents. `packages/ui`: shadcn/ui components, the
  theme and the icon, no app logic. `packages/voice`: speech through the service the user chose. `packages/services`: the saved
  services, and pictures and chat answers from the ones that are not Chrome. `packages/render`: the finished
  video from pictures and speech, with ffmpeg. `packages/social`: the Postiz client, without Electron, and a
  stand-in Postiz for tests. Create a new package only when its first code lands.
- **tabgate.** `vendor/tabgate` is a git subtree of [tabgate](https://github.com/Aryan-mor/tabgate) and part
  of this workspace. `apps/extension`: the Chrome extension. `apps/bridge`: the local API as a program in a
  terminal. `packages/bridge`: the server the extension connects to, the jobs for Gemini and Flow and the
  local API for programs (`src/api`), without Electron or a database. `packages/protocol`: messages between
  app and extension. Change them here, together with the code that uses them. Keep StoryPilot's own things
  out of them, and write their commit messages for tabgate's readers too, because those appear there.
- **Subtree sync.** Get changes with
  `git subtree pull --prefix=vendor/tabgate https://github.com/Aryan-mor/tabgate.git main --squash -m "chore: update tabgate"`,
  and publish with `git subtree push --prefix=vendor/tabgate https://github.com/Aryan-mor/tabgate.git main`,
  which is a push to a public repo. Never rebase or squash-merge the commits that `git subtree` made. Run
  pnpm from the root of StoryPilot. After a dependency change under `vendor/tabgate`, also run
  `pnpm --dir vendor/tabgate install --lockfile-only`, because tabgate's CI installs from its own lockfile.
- **Desktop folders.** `src/main` (window, system access), `src/preload` (the small API given to the
  UI), `src/renderer` (React), `src/shared` (types and schemas both sides use). In the renderer, one
  folder per feature in `src/features`.
- **Commands.** Everything the user can do with saved data is a command in `packages/core`, made with
  `defineCommand`. The UI calls it with `window.storypilot.run`, so it needs no channel of its own.
  Each command is also an MCP tool: write its description for an agent and choose the right `effect`.
- **Agents.** A new feature that the user can use in the app gets, in the same change, its MCP tool, its agent
  help (`packages/mcp/src/help/help-topics.ts`) and a test, through the same code as the UI. A job, which is no
  command, is a tool in `packages/mcp`. Sign-ins, keys, plugins and connections stay out of MCP, because they
  open the user's accounts, run programs or cost money, and so does lifting a warning. Anything else that stays
  out gets its reason in `apps/desktop/src/main/mcp/mcp-coverage.test.ts`.
- **Services.** Adding, choosing, installing ([plugins](docs/plugins.md)) and removing them is never a command, because a command line runs
  programs and a service costs money. The same goes for the settings of a plugin, which hold keys.
- **Local API.** Turning it on or off, renewing its key and lifting a warning are never commands, so an
  agent cannot do them. A failure that the OpenAI libraries would repeat (408, 409, 429, 5xx) is used only
  when nothing was sent, or it carries `x-should-retry: false`.
- **Publishing.** Connecting Postiz is never a command: it acts on the user's
  channels. A post is saved as "sending" before its request, and nothing is sent to that channel again until
  Postiz was asked. A post carries the id of its upload in its settings.
- **Database.** SQLite, so ids are `text` columns made with `brandedText`, and the UUID comes from code
  (`gen_random_uuid()` above is for Postgres). After changing a `table.ts`, run
  `pnpm --filter @packages/db db:generate --name <change>`. Never edit a migration that was released.
  `openDatabase` keeps foreign keys off while it migrates, so take the `PRAGMA foreign_keys` lines out of a
  generated one, and copy the data of a replaced column by hand.
- **Extension.** It is `vendor/tabgate/apps/extension`, and the paths in the next rule start there. Ask only for permissions that are used now. Register Chrome event listeners at the top
  level of `background.ts`.
- **Page scripts.** `src/flow-page.ts` and `src/gemini-page.ts` are each built on their own as one plain
  file, because Chrome runs them inside the page. Everything they look for is in `page/selectors.ts` of
  their site. What both sites need is in `src/page`, `src/tabs` and `src/desk`. The extension presses
  Flow's button through `chrome.debugger`, and the user presses it only when that fails. Gemini needs no
  debugger.
- **Jobs in Chrome.** Each one starts through `createChromeJobs` in `packages/bridge`, so only one runs at
  a time. The app's own jobs go through `start`, requests of other programs through `api`, which waits
  behind the app. A warning of Flow or Gemini locks that site there; only the user's click unlocks it. A message to Gemini must explain everything itself, because the chat can be gone. The one
  exception is the check of a new script: it relies on the chat, and its answer is dropped when the
  chat changed.
- **Installer.** `apps/desktop/electron-builder.yml`. Vite bundles everything the app needs into `out`,
  so packages of the desktop app belong in `devDependencies`.
- **Icon.** The source is `packages/ui/assets/icon.svg`. `apps/desktop/resources/icon.png` (window),
  `icon.ico` (installer and shortcuts) are exports of it, so make them again when it changes. The extension
  has tabgate's own icon.
- **Main and UI.** The UI has no Node access. Each new channel gets a constant and a type in
  `src/shared`, and the main process parses its input with Zod.
  Zod stays out of the renderer: import only types and plain constants there. API keys never reach
  the UI and are saved only through Electron's `safeStorage`.
- **Imports.** Vite resolves modules here: relative imports have no `.js` suffix (this overrides the
  NodeNext note above).
- **Pages.** Sections are listed in `src/renderer/src/sections.ts`. A section without its own route
  shows the "Not built yet" page. When you build one, add its route in `router.tsx`.
- **Look.** Use the tokens in `packages/ui/src/styles/theme.css`. Raised controls use `shadow-key` and
  `shadow-key-pressed`; surfaces use `shadow-panel`. Check light and dark.
- **Private data.** This is an open-source repo: no account names, ids, emails or tokens in it.
