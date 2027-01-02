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
  services, pictures and chat answers from them, and the client of tabgate. `packages/render`: the finished
  video from pictures and speech, with ffmpeg. `packages/faces`: finds faces in pictures on this computer and
  tells the characters apart by their sheets. `packages/local-video`: short videos from a picture, made on this
  computer. `packages/social`: the Postiz client, without Electron, and a stand-in Postiz for tests. Create a new package only when its first code lands.
- **tabgate service.** Gemini and Google Flow run through [tabgate](https://github.com/Aryan-mor/tabgate),
  a separate program with its own repo and Chrome extension. StoryPilot talks to it over HTTP only, through
  `packages/services/src/tabgate`, and imports none of its code. Tests use the stand-in there. Connecting it
  is never in MCP. Only the person lifts a Google warning, on tabgate's own page: StoryPilot has no channel,
  tool or call for it, and only learns from tabgate's status that the warning is gone.
- **Local video.** WanGP, a separate program that the user installs, makes the videos. StoryPilot starts it hidden
  for one video at a time and imports none of its code; only `packages/local-video/src/wangp` knows it. It runs only
  in the version that was tested (`WANGP_COMMIT`). Tests use the stand-in engine: none touches the graphics card.
- **Desktop folders.** `src/main` (window, system access), `src/preload` (the small API given to the
  UI), `src/renderer` (React), `src/shared` (types and schemas both sides use). In the renderer, one
  folder per feature in `src/features`.
- **Commands.** Everything the user can do with saved data is a command in `packages/core`, made with
  `defineCommand`. The UI calls it with `window.storypilot.run`, so it needs no channel of its own.
  Each command is also an MCP tool: write its description for an agent and choose the right `effect`.
- **Agents.** A new feature that the user can use in the app gets, in the same change, its MCP tool, its agent
  help (`packages/mcp/src/help/help-topics.ts`) and a test, through the same code as the UI. A job, which is no
  command, is a tool in `packages/mcp`. Sign-ins, keys, plugins and connections stay out of MCP, because they
  open the user's accounts, run programs or cost money, and so does lifting a warning. Of tabgate, agents can only
  read the state (`tabgate_status`), never its key, code, address or accounts. Anything else that stays
  out gets its reason in `apps/desktop/src/main/mcp/mcp-coverage.test.ts`.
- **Services.** Adding, choosing, installing ([plugins](docs/plugins.md)) and removing them is never a command, because a command line runs
  programs and a service costs money. The same goes for the settings of a plugin, which hold keys.
- **Publishing.** Connecting Postiz is never a command: it acts on the user's
  channels. A post is saved as "sending" before its request, and nothing is sent to that channel again until
  Postiz was asked. A post carries the id of its upload in its settings.
- **Database.** SQLite, so ids are `text` columns made with `brandedText`, and the UUID comes from code
  (`gen_random_uuid()` above is for Postgres). After changing a `table.ts`, run
  `pnpm --filter @packages/db db:generate --name <change>`. Never edit a migration that was released.
  `openDatabase` keeps foreign keys off while it migrates, so take the `PRAGMA foreign_keys` lines out of a
  generated one, and copy the data of a replaced column by hand.
- **Installer.** `apps/desktop/electron-builder.yml`. Vite bundles everything the app needs into `out`,
  so packages of the desktop app belong in `devDependencies`.
- **Icon.** The source is `packages/ui/assets/icon.svg`. `apps/desktop/resources/icon.png` (window),
  `icon.ico` (installer and shortcuts) are exports of it, so make them again when it changes.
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
