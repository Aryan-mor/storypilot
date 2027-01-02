import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import { cpSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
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

const requireOfFaces = createRequire(
  path.resolve(import.meta.dirname, "../../packages/faces/package.json"),
);

const folderOf = (name: string): string =>
  path.dirname(requireOfFaces.resolve(`${name}/package.json`));

const FACE_MODELS = /^(ssd_mobilenetv1|face_landmark_68|face_recognition)_model[.-]/;

/** Only the weights and wasm files that finding faces uses. */
const copyFaceFiles = (dir: string): void => {
  const copy = (from: string, to: string, wanted: RegExp): void => {
    for (const file of readdirSync(from).filter((name) => wanted.test(name))) {
      cpSync(path.join(from, file), path.join(dir, to, file));
    }
  };
  copy(path.join(folderOf("@vladmandic/face-api"), "model"), "face-models", FACE_MODELS);
  copy(path.join(folderOf("@tensorflow/tfjs-backend-wasm"), "dist"), "face-wasm", /\.wasm$/);
};

/** The app reads its database migrations, fonts, audio and face files next to the main bundle. */
const copyFiles = (): Plugin => ({
  name: "copy-files",
  writeBundle: ({ dir = "" }) => {
    cpSync(MIGRATIONS, path.join(dir, "migrations"), { recursive: true });
    cpSync(FONTS, path.join(dir, "fonts"), { recursive: true });
    cpSync(AUDIO, path.join(dir, "audio"), { recursive: true });
    copyFaceFiles(dir);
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
