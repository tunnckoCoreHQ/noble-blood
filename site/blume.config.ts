import { defineConfig } from "blume";
import { cloudflare } from "blume/deploy";

export default defineConfig({
  title: "noble-blood",
  description: "One crypto API for Blood, over its native crypto and our own. Inspired by the noble libraries, not affiliated with them, and not audited.",
  // Blume also takes the favicon from this file.
  logo: "/icon.svg",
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
    accent: "#22d3ee",
    background: "#050b1a",
    mode: "dark",
    toggle: false,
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
      details: "One crypto API for Blood, over its native crypto and our own. Inspired by the noble libraries, not affiliated with them, and not audited.",
    },
  },
  deployment: cloudflare({
    output: "static",
    site: "https://noble-blood.wgw.lol",
  }),
});
