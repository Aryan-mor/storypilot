import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import { cpSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "font-src 'self' data:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
].join("; ");

/** Builds only: the dev server needs inline scripts for hot reload. */
const contentSecurityPolicy = (): Plugin => ({
  apply: "build",
  name: "content-security-policy",
  transformIndexHtml: () => [
    {
      attrs: { content: CONTENT_SECURITY_POLICY, "http-equiv": "Content-Security-Policy" },
      injectTo: "head-prepend",
      tag: "meta",
    },
  ],
});

const MIGRATIONS = path.resolve(import.meta.dirname, "../../packages/db/migrations");

const FONTS = path.resolve(import.meta.dirname, "../../packages/render/assets/fonts");

const AUDIO = path.resolve(import.meta.dirname, "../../packages/render/assets/audio");

/** The app reads its database migrations, fonts, and audio assets next to the main bundle. */
const copyFiles = (): Plugin => ({
  name: "copy-files",
  writeBundle: ({ dir = "" }) => {
    cpSync(MIGRATIONS, path.join(dir, "migrations"), { recursive: true });
    cpSync(FONTS, path.join(dir, "fonts"), { recursive: true });
    cpSync(AUDIO, path.join(dir, "audio"), { recursive: true });
  },
});

export default defineConfig({
  main: { plugins: [copyFiles()] },
  preload: {
    build: {
      // A sandboxed preload must be one CommonJS file with its dependencies inside.
      externalizeDeps: false,
      rolldownOptions: { output: { entryFileNames: "[name].cjs", format: "cjs" } },
    },
  },
  renderer: {
    plugins: [react(), tailwindcss(), contentSecurityPolicy()],
    resolve: { alias: { "@": path.resolve(import.meta.dirname, "src/renderer/src") } },
  },
});
