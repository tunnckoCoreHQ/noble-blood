# Overview

One crypto API for Blood, over its native crypto and our own. Inspired by the noble libraries, not affiliated with them, and not audited.

## The parts

The folder `site` builds the landing page and the docs from `docs`. The other parts are what the repo ships.

| Part | What it is |
| --- | --- |
| `crates/noble-blood-core` | The library. It holds the behavior, and it knows nothing of the command line. |
| `crates/noble-blood-cli` | The binary `noble-blood`. It reads arguments, calls the library, and prints. |
| `docs` | The documents for users and their agents. |
| `site` | The site, which publishes `docs` under `/docs`. |
