import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    rolldownOptions: {
      input: { background: "src/background.ts", popup: "popup.html" },
      // The manifest names background.js, so entry files get no hash.
      output: { entryFileNames: "[name].js" },
    },
  },
  plugins: [react(), tailwindcss()],
});
