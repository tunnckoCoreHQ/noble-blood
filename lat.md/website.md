# The site

The site at https://noble-blood.wgw.lol has a landing page and the docs. Blume builds it from the folder `docs`, and Cloudflare serves the files as static assets. The only Worker code is for [[website#Brand#The film|the film]].

The project is the folder `site`, with its own `package.json` and lockfile.

- The landing page at `/` is [[site/pages/index.astro]]. It presents a crypto library: the command that installs each package, one example with the line that wipes a key, what is in it, the line that switches between AWS-LC and pure Blood, six calls of [[docs/guide/speed.md]] with their factor against the noble libraries as a chart, and the small program from there. How the library is built stays in the docs and here. The page reads the version of its commands from [[pkg/core/package.blood]], because a release writes only the packages, the README, and the guide.
- The page `docs/guide/install.md` is `/docs/guide/install`. The sidebar follows the folders.
- A code block in Blood is written as `rust`, because no highlighter knows Blood. The file `site/theme.css` shows the label "Blood" on it.
- A code block never scrolls. The lines are broken by hand for a phone of 390 px, where 50 characters fit, and [[tools/code-width.sh]] refuses a longer line of Blood in the README and in `docs`. Only a long command or URL wraps: [[site/code-wrap.ts]] marks where it can break, and a copy of the code does not change.
- Blume also writes a Markdown copy of each page and an `llms.txt` for agents. The text of `agents.llmsTxt.details` in [[site/blume.config.ts]] is the warning, which follows the description.

## Brand

The brand is a knight's helmet in red light on black. The name in the logo and on the landing page is "Noble Blood". The packages, the repo, and the text of the docs keep "noble-blood".

- **No number is in Marcellus,** because its digits have different heights. The chart of the landing page has Geist, with digits of one width. Its bars are to scale.
- **The logo** is `site/public/logo.svg`, a mask. The favicon `site/public/icon.svg` is the same mask in black on red.
- **The fonts** are Marcellus for headings, Geist for text, and Geist Mono for code. Marcellus has only one weight, so no heading is bold.
- **The landing page is black** in the light theme too, with its header and footer. The docs follow the theme of the reader.
- **The buttons and the marked line of code are stamps of ink,** like the highlights of [blood-lang.org](https://blood-lang.org): flat red, bold black text, and rough edges. An SVG filter roughens only the layer behind the text. Each stamp has its own seed, so no two have the same edge.
- **On a phone, the pictures are behind the text.** Each picture fades to black where the text of its section starts, and a section fits in about one screen. The top fills the first screen. The browser can leave only 390 by 606 pixels for the page, so the heights are in `svh`.
- **The code is in panels, and no line scrolls.** The example of ML-DSA-65 has lines of at most 48 characters, and the size of its font on a phone follows from that. So a longer line needs another size. Check that the example compiles, and that it does not without the marked line.
- **The top has only the name, one paragraph, and the button,** on a phone and on a desktop. The note "Early and not audited. Not for production." is in the footer of every page, beside the one about the noble libraries.
- **Nothing is see-through or blurred.** `site/theme.css` turns off the glass that Blume has in its header and its search.

### The pictures

The red pictures in `site/public/brand` are finished files, and nothing colors them in the browser. Each has two widths. The CSS of the landing page fades their edges into the black, because the fade depends on the width of the window.

The photos are from the Cleveland Museum of Art, under CC0. Their brightness picks a color between black, red, and a light skin tone.

| File | Photo |
| --- | --- |
| `helmet` | [Savoyard Helmet (Todenkopf)](https://clevelandart.org/art/2013.50) |
| `gauntlet` | [Gothic Mitten Gauntlet for the Right Hand](https://clevelandart.org/art/1916.2081) |
| `visor` | [Close Helmet in Maximilian Style](https://clevelandart.org/art/1916.1855) |
| `steel` | [Close Helmet for the Field](https://clevelandart.org/art/1916.1946.a) |

The file `site/public/social.jpg` is the image for social media of the landing page. Blume draws the ones of the docs, in the same colors and fonts.

### The film

A play button on the nose of the helmet, below the eyes, opens the film of noble-blood, with sound, over the whole window. Its place is a part of the picture, so it stays there at every width.

- **Nothing of the film loads before the click.** The video has `preload="none"`, and its poster is a black picture inside the page.
- **It is a `<dialog>`,** so Escape closes it, and the keyboard goes back to the play button. It also closes at the end of the film. A phone plays it in its own full screen.
- **It is one H.264 file** in `site/public/film`, because every browser plays that. A static file on Cloudflare can have at most 25 MiB. Encode it from the master, which is not in the repo, and compare the smallest text and the red with it. `blood pkg add` fetches only the folder of a package, so the film costs the users of the library nothing.
- **[[site/worker.ts]] gives parts of the file.** Cloudflare answers such a request with the whole static file, and Safari then plays nothing. [[site/cloudflare.config.ts]] sends only `/film/*` through this code. The size of the file is from [[site/vite.config.ts]], because the response of an asset does not have it.
- **The music** is "Mechanolith" by Kevin MacLeod, under CC BY 4.0. The film names it at its end.

## Colors

The red is `#dc1f3a`, the one of blood-lang.org. On black it is too dark for small text, which is `#f4475f` there.

The site is red on black, or on a warm white in light docs, and it has no blue and no cyan. [[site/theme.ts]] holds every color that Blume has a setting for, also those of the code and of the images for social media.

The file `site/theme.css` mixes the other ones from them, and replaces the blues that Blume has by default.

An error is orange, because red is the color of a link. A new color needs a contrast of 4.5 to 1 against its background, in light and in dark. The stamps are the exception: their black on red has 4.1 to 1, as on blood-lang.org.

## The tables of speed

The page [[docs/guide/speed.md]] is plain Markdown, and its factors, such as "38x", are bold text. The plugin [[site/speed-tables.ts]] finds a table with a factor at build time, and `site/theme.css` colors it.

- **The faster, the greener.** Each factor has a bar, and a full bar is 50x. The green is weakest at 1x, and full from 20x on. No other part of the site has it.
- **A slower call is red in a dashed frame,** without a bar. So the number and the frame say it without the color.
- **On a phone, a row is three columns under its name,** with each factor above its number. Nothing scrolls sideways at 360 pixels.

Blume has no setting for a Markdown plugin. The file adds it as an Astro integration, and the build fails when Astro no longer takes it.

## Build

`pnpm build` writes the site to `site/dist`. The command `cf build` packs it for Cloudflare, and [[site/vite.config.ts]] hands it that folder. The file [[site/cloudflare.config.ts]] is the only config of the Worker.

A local `pnpm exec vite preview` after `pnpm exec cf build` serves the output with the Worker, and `curl -H "Range: bytes=0-1"` for the film must then give the status 206.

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
