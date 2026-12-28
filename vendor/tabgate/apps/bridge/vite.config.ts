import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rolldownOptions: { output: { entryFileNames: "tabgate.js" } },
    ssr: "src/tabgate.ts",
    target: "node24",
  },
  // One file that runs without the workspace. The keychain is a native module, so it stays outside.
  ssr: { external: ["@napi-rs/keyring"], noExternal: true },
});
