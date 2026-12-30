import { defineConfig } from "blume";
import { cloudflare } from "blume/deploy";
import { codeThemes, colors, ogPalette } from "./theme.ts";

const description = "A crypto library for Blood: hashes, signatures, encryption, key derivation, and post-quantum key exchange.";
const warning =
  "Do not use it in production: Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC. Inspired by the noble libraries, not affiliated with Paul Miller.";

export default defineConfig({
  title: "noble-blood",
  description,
  // Blume takes the favicon from `public/icon.svg`.
  logo: "/logo.svg",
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
      display: { name: "Besley", weights: [600, 900], fallback: "serif" },
      body: { name: "Libre Franklin", weights: [400, 500, 600, 700] },
      mono: "ibm-plex-mono",
    },
  },
  markdown: {
    code: { theme: codeThemes },
  },
  navigation: {
    actions: [{ href: "/", label: "Docs" }],
  },
  footer: {
    copyright: "Released under the Apache-2.0 License.",
    links: [{ label: "GitHub", href: "https://github.com/tunnckoCoreHQ/noble-blood" }],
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
      description: "Hashes, signatures, encryption, key derivation, and post-quantum key exchange for Blood. Not audited, and not for production.",
      titles: { "/": "Noble blood runs red." },
    },
  },
  deployment: cloudflare({
    output: "static",
    site: "https://noble-blood.wgw.lol",
  }),
});
