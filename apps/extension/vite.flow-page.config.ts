import { defineConfig } from "vite";

/** Chrome runs a script inside a page as one plain file, so it cannot share chunks with the rest. */
export default defineConfig({
  build: {
    emptyOutDir: false,
    rolldownOptions: {
      input: "src/flow-page.ts",
      output: { entryFileNames: "[name].js", format: "iife" },
    },
  },
  publicDir: false,
});
