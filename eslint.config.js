import pluginReactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import base from "./eslint.base.js";

const REACT_CODE = ["apps/desktop/src/renderer/**/*.{ts,tsx}", "packages/ui/**/*.{ts,tsx}"];

/** Code of tabgate that was once part of this repo. */
const TABGATE_PACKAGES = ["bridge", "protocol"].map((name) => `@packages/${name}`);

/**
 * One config for the whole monorepo: base rules everywhere, React hooks rules where React runs.
 *
 * @type {import("eslint").Linter.Config[]}
 */
export default [
  ...base,
  {
    ignores: [
      "**/.claude/**",
      "**/.turbo/**",
      "**/dist/**",
      "**/out/**",
      "**/release/**",
      "**/coverage/**",
    ],
  },
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: TABGATE_PACKAGES.flatMap((name) => [name, `${name}/*`]),
              message:
                "tabgate is a separate program. Talk to it through @packages/services/tabgate.",
            },
          ],
        },
      ],
    },
  },
  {
    files: REACT_CODE,
    languageOptions: { globals: { ...globals.browser } },
    ...pluginReactHooks.configs.flat.recommended,
  },
];
