import { defineConfig } from "blume";
import { cloudflare } from "blume/deploy";
import { codeWrap } from "./code-wrap.ts";
import { speedTables } from "./speed-tables.ts";
import { codeThemes, colors, ogPalette } from "./theme.ts";

const description = "Cryptography for the Blood language: hashes, curves, signatures, encryption, key derivation, and post-quantum key exchange. No secret left in memory, enforced at compile time.";
const warning =
  "Do not use it in production: Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC. Inspired by the noble libraries, not affiliated with Paul Miller.";

export default defineConfig({
  title: "noble-blood",
  description,
  // Blume takes the favicon from `public/icon.svg`.
  logo: { image: "/logo.svg", text: "Noble Blood" },
  basePath: "/docs",
  content: {
    root: "../docs",
  },
  github: {
    owner: "tunnckoCoreHQ",
    repo: "noble-blood",
    branch: "master",
    dir: "site",
  },
  theme: {
    ...colors,
    radius: "sm",
    mode: "system",
    fonts: {
      display: { name: "Marcellus", weights: [400], fallback: "serif" },
      body: { name: "Geist", weights: ["400..800"] },
      mono: "geist-mono",
    },
  },
  markdown: {
    code: { theme: codeThemes },
  },
  integrations: [
    speedTables,
    {
      name: codeWrap.name,
      hooks: {
        // Blume has no setting for a transformer of Shiki. Astro keeps rendered pages until its config changes as JSON,
        // which has no functions, so their text goes in too.
        "astro:config:setup": ({ updateConfig }) => {
          const source = `${codeWrap.span}${codeWrap.line}`;
          updateConfig({ markdown: { shikiConfig: { transformers: [{ ...codeWrap, source }] } } });
        },
      },
    },
  ],
  navigation: {
    actions: [{ href: "/", label: "Docs" }],
  },
  footer: {
    copyright: "Early and not audited. Not for production. Inspired by the noble libraries, not affiliated with Paul Miller. Released under the Apache-2.0 License.",
  },
  agents: {
    llmsTxt: {
      details: warning,
    },
  },
  seo: {
    og: {
      logo: "/logo.svg",
      palette: ogPalette,
      description: "Hashes, curves, signatures, encryption, key derivation, and post-quantum key exchange for Blood. Not audited, and not for production.",
    },
  },
  deployment: cloudflare({
    output: "static",
    site: "https://noble-blood.wgw.lol",
  }),
});
