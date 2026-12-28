import { defineConfig } from "vite";

/**
 * Chrome runs a script inside a page as one plain file, so it cannot share chunks with the rest.
 * Each site is built on its own: `--mode flow` makes `flow-page.js`.
 */
export default defineConfig(({ mode }) => ({
  build: {
    emptyOutDir: false,
    rolldownOptions: {
      input: `src/${mode}-page.ts`,
      output: { entryFileNames: "[name].js", format: "iife" },
    },
  },
  publicDir: false,
}));
