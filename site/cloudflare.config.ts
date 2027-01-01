import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./worker.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "noble-blood-site",
    compatibilityDate: "2026-12-01",
    entrypoint,
    env: { ASSETS: bindings.assets() },
    // A preview is served at `<name>.noble-blood.wgw.lol`: `pr-<number>` for a pull request, and `nightly` for `master`.
    domains: [{ hostname: "noble-blood.wgw.lol", production: true, previews: true }],
    workersDev: false,
    previewUrls: false,
    assets: {
      // Blume links pages without a trailing slash.
      htmlHandling: "drop-trailing-slash",
      notFoundHandling: "404-page",
      // The Worker code runs for the film only.
      runWorkerFirst: ["/film/*"],
    },
  },
});
