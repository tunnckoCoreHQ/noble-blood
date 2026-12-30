# The site

The site at https://noble-blood.wgw.lol has a landing page and the docs. Blume builds it from the folder `docs`, and Cloudflare serves the files as static assets. The site has no Worker code.

The project is the folder `site`, with its own `package.json` and lockfile.

- The landing page at `/` is [[site/pages/index.astro]]. It presents a crypto library: how to install it, one example with the line that picks AWS-LC, and what is in it. How the library is built stays in the docs and here. The page reads the version of its `Dep` from [[pkg/core/package.blood]], because a release writes only the packages, the README, and the guide.
- The page `docs/guide/install.md` is `/docs/guide/install`. The sidebar follows the folders.
- The logo is `site/public/logo.svg`, a crown in vertical bars, which is how an engraving shows the color red. The favicon `site/public/icon.svg` is the same crown without the bars, because they vanish at that size.
- A code block in Blood is written as `rust`, because no highlighter knows Blood. The file `site/theme.css` shows the label "Blood" on it.
- Blume also writes a Markdown copy of each page and an `llms.txt` for agents. The text of `agents.llmsTxt.details` in [[site/blume.config.ts]] is the warning, which follows the description.

## Colors

The site is blood red, and it has no blue and no cyan. [[site/theme.ts]] holds every color that Blume has a setting for, also those of the code and of the images for social media.

The file `site/theme.css` mixes the other ones from them, and replaces the blues that Blume has by default.

An error is orange, because red is the color of a link. A new color needs a contrast of 4.5 to 1 against its background, in light and in dark.

## Build

`pnpm build` writes the site to `site/dist`. The command `cf build` packs it for Cloudflare, and [[site/vite.config.ts]] hands it that folder. The file [[site/cloudflare.config.ts]] is the only config of the Worker.

## Deploys

The domain itself changes only with a release. A merge to `master` goes to `nightly.noble-blood.wgw.lol`, and a pull request that changes what the site shows gets a preview of its own. The release PR gets none.

| Event | What runs |
| --- | --- |
| A pull request that changes what the site shows opens or gets a push | [[.depot/workflows/preview.yml]] waits for the checks, deploys `pr-<number>.noble-blood.wgw.lol`, and writes the address in one comment. |
| Any pull request but the release PR closes or merges | The same job deletes the preview and marks the comment. Without a preview it does nothing. |
| A normal merge to `master` | The job `nightly site` of [[.depot/workflows/release.yml]] deploys the preview `nightly`, which nothing deletes. |
| The merge of the release PR | The job `prod site` of the same workflow puts the new version on `noble-blood.wgw.lol`. |

The job of the preview waits in its first step, because `needs` cannot name a job of another workflow. It is not a job of `ci`, because a skipped job shows on every other pull request.

The release PR changes the install steps in `docs`, so it matches the path filter. The `if` of the job leaves it out on every event, and its check `preview / preview` shows as skipped. It counts as the release PR only when the bot of Depot opened it from the branch `release/master` of this repo.

The delete runs on every other close. The path filter looks at the final diff of the pull request, which can lose the change to the site that made the preview.

The delete checks out the default branch, because the branch of a closed pull request can be gone. A push and a close stop the run before them, so an older run cannot deploy the preview again after the delete.

The step that deploys or deletes is the only one with the secrets in its `env`. So the action `build-site` builds everything first, and the deploy uploads that output with `--prebuilt`. It builds a preview and the nightly with `CLOUDFLARE_PREVIEW_BUILD=true`, because `cf previews deploy` refuses a production build.

### version.json

Every deploy serves the static file `/version.json`, which names the commit that it shows. The script [[.depot/version.sh]] writes it after the build, with the header `Cache-Control: no-store`.

| Field | Value |
| --- | --- |
| `commit` | The full SHA. In a preview it is the head of the pull request, not the merge commit that CI checks out. |
| `source` | The tree of that commit on GitHub. |
| `channel` | `preview`, `nightly`, or `prod`. |
| `version` | The version that the push publishes. It is `null` in a preview, and on a nightly that publishes none. |
| `pr` | The number of the pull request in a preview, else `null`. |
| `built_at` | The time of the build, in UTC. |

After each deploy, the job reads the file from the public address for up to a minute. It fails when the file does not name the commit that it deployed. A local `pnpm build` writes no such file.

### Turn the deploys on

A new repo deploys no site until it has two Depot CI secrets. Until then the jobs build the site and skip the deploy with a warning.

1. Deploy once from the folder `site` with a login that can create a Worker: `pnpm exec cf login`, then `pnpm build` and `pnpm exec cf deploy`. A token for one Worker needs that Worker to exist.
2. Make an account-owned API token with two permissions: `Individual Workers Editor` on the Worker `noble-blood-site`, and `Workers Routes Write` on the zone `wgw.lol`.
3. Add the secrets. Each command asks for the value. `CLOUDFLARE_API_TOKEN` comes last, because it turns the deploys on. It has two variants with the same value: one for `master`, and one for the workflow `preview.yml`. No other workflow gets it.

```sh
depot ci secrets set CLOUDFLARE_ACCOUNT_ID noble-blood --repo tunnckoCoreHQ/noble-blood
depot ci secrets set CLOUDFLARE_API_TOKEN noble-blood --repo tunnckoCoreHQ/noble-blood --branch master
depot ci secrets set CLOUDFLARE_API_TOKEN noble-blood-preview --repo tunnckoCoreHQ/noble-blood --workflow preview.yml
```
