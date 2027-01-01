# Agents

This repo is part of the tunnckoCoreHQ T3 Code project, the `~/github/tunnckoCoreHQ` folder. Agents launch from that folder, which loads the org skills from the `skills` repo and the root `AGENTS.md`. This repo has no skills folder of its own.

One crypto API for Blood, over AWS-LC, and over pure Blood where AWS-LC has no algorithm or a program wants no C code. Inspired by the noble libraries. Not affiliated with Paul Miller, and not audited.

## Read first

- The page `lat.md/lat.md` lists the pages of the knowledge base. Read it, then the page that covers your change.
- The glossary `GLOSSARY.md` owns the terms. Use them as written. It is a link to `docs/reference/glossary.md`.
- The folder `lat.md/adr/` holds the decisions. Read the ADR before you change what it decided. Read `0001-one-api-over-any-implementation.md` and `0006-aws-lc-by-default.md` before you add an algorithm.

## Checks

Run all of these before you report a change as done. CI runs the same commands.

```sh
nix develop            # Blood and Clang, in any shell without them
blood pkg fetch        # once in a new checkout
blood check
blood lint
blood test                # with pure Blood
bash tools/test-awslc.sh  # the same tests with AWS-LC
bash tools/awslc-archives.sh
bash tools/code-width.sh  # the code blocks of the README and docs
bash tools/ctgrind.sh  # a change to code that handles a secret
bash tools/memory.sh   # a change to code that handles a secret
bash tools/vectors.sh  # a change to an algorithm, or to its test vectors
```

A change to `lat.md`, `docs`, or `site` also runs these commands in the folder `site`:

```sh
pnpm install
pnpm lat
pnpm validate
pnpm build
```

## Rules of this repo

- The folder `docs` holds the documents for users and their agents, and the site publishes it. A change to what a user types or sees updates them in the same commit.
- The folder `lat.md` is the knowledge base of this repo, in the format of lat.md. A change to the behavior, the architecture, or a decision updates it in the same commit.
- A page in `lat.md` or `docs` carries no date and no change log. The Git history is the log.
- A pull request that adds an algorithm with a secret adds it to `tools/memory.sh`, with the values between its steps that give the secret away. Wipe only with `wipe`, `wipe_stack`, and `wipe_deep_stack` of `noble_blood.core`.
- A pull request that adds an algorithm adds its sources of test vectors to `tools/vectors`, and its row to the table in the README. The page `lat.md/development.md` says how.
- Never name an algorithm in the README, `docs`, or `site` before its code is on `master`. Never call this library safe, audited, or ready for production.
- A package in `pkg/<name>` has the name and the namespace `noble_blood.<name>`. Never use only `noble`, which reads as a library of Paul Miller. It starts with the version of `pkg/core`, and with `caps: []` unless it needs more.
- An algorithm that AWS-LC has runs with AWS-LC and in pure Blood. Both pass the same tests, and give the same bytes and the same refusals. Where AWS-LC differs, our rule wins. Never let one take the place of the other in silence.
- RSA is the one exception: it runs with AWS-LC only, and with pure Blood it fails with `Unsupported`. ADR 0009 says why. Another algorithm without pure-Blood code needs a decision of the user, and its name in `supports` of `pkg/core/crypto.blood`.
- Never write an RSA operation of our own: no padding, no modular exponentiation, and no test of a prime.
- In `pkg`, C code is only in `pkg/awslc`. No other package there gets `ffi` or `allow_ffi`.
- Read `blood guide` before you write Blood. Blood is pre-alpha: look up a signature with `blood map --sig`, do not recall it.
- `check` and `test` share the store of the checkout, and the later one can cancel the earlier one. To run them at the same time, give one of them its own: `blood --slot check check`.
- Before you remove a worktree, run `bash tools/free-store.sh` in it, because its stores are in `~/.cache` and stay. Never delete another part of `~/.cache`.
- Never print, log, or save a secret or the environment. No `env`, `printenv`, `export`, `declare -x`, `set`, or `nix print-dev-env` into the terminal, a file, a prompt, or a message, and never open a file that may hold their output.
- A command that needs a secret reads it itself, from the variable or the file, or gets it through a pipe, such as `printf %s "$TOKEN" | tool --from-stdin`. It never goes in an argument, because other programs can see those.
- To use Blood, prefix the command (`nix develop -c <command>`), or set only `PATH` and `BLOOD_CC`.
- Never create a branch by hand. Work on the branch that T3 Code made for your thread. When you need another one, its name starts with `t3code/`.
- Never change a version in `pkg/*/package.blood` unless the user asks for the first release. The merge of that change makes a release, and later ones come from the workflow `auto-release`.
- Never approve, merge, or push to the release pull request from `release/master`, because its merge ships prod. The workflow `auto-release` makes it, approves it, and merges it.
- Never start `auto-release` by hand unless the user asks. A pull request that must wait for others keeps the label `do not merge`, so half a change never lands on `master`.
