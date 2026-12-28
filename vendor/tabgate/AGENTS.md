# AGENTS.md

pnpm + TypeScript (strict, ESM) + ESLint + Prettier. Use pnpm, never npm or yarn.

## Before you finish

`pnpm format:check`, `pnpm lint` (0 warnings), `pnpm check-types`, `pnpm test` and `pnpm build` pass.
Never fix a failure by weakening a lint rule or a tsconfig option.

## Code

- Group code by feature. One file, one job; small functions with early returns; named exports.
- No `any`. Parse with Zod where data comes in: the API, the socket, files and typed commands.
- Relative imports have no `.js` suffix, because Vite resolves them.
- Comments: none by default, at most two lines that explain why. JSDoc for exports.
- Conventional Commits.

## Rules of this project

- In `packages`, "the app" means the host program. A host is tabgate or StoryPilot, so keep the
  packages free of one host's names.
- `src/flow-page.ts` and `src/gemini-page.ts` of the extension are each built as one plain file,
  because Chrome runs them inside the page. Everything they look for is in `page/selectors.ts`.
- One job runs in Chrome at a time. A warning of Flow or Gemini locks that site until a person lifts it.
- A request that may have reached Google is never sent again by itself.
- The extension asks only for permissions that it uses, and registers Chrome listeners at the top level
  of `background.ts`.
- No account names, ids, emails or keys in the repository.
