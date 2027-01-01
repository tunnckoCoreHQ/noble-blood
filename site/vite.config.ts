import { statSync } from "node:fs";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

// `blume build` writes the site to `dist`. Vite hands that folder to the Worker as its static assets.
export default defineConfig({
  publicDir: "dist",
  define: { FILM_BYTES: statSync("public/film/noble-blood.mp4").size },
  plugins: [cloudflare()],
});
