# Development

The root `AGENTS.md` gives the checks and the rules of the repo. This page says how the documents are written, and how a change lands on `master`.

## Conventions

The pages of `lat.md/` follow the lat.md format, and `pnpm lat` in `site` runs `lat-core check` on them. It fails on a link whose target is gone and on a section with no short first paragraph.

- A page explains a reason, a boundary, or a limit that the code cannot show.
- Each section starts with a paragraph of at most 250 characters.
- A link to a page, a file, or a symbol is a wiki link, such as `[[overview#The parts]]`.
- A comment `// @lat: [[section]]` in the code links to the section that explains that code.
- A page of `docs/` starts with frontmatter that has a `description`, and then the title as a `#` heading. A `title` in the frontmatter too would show it two times. It names only what a user types or sees.
- A code block in `docs/` or the README has at most 50 characters in a line of Blood, and 80 in any other, which `bash tools/code-width.sh` checks. A line with a URL may be longer. Blood has no formatter, so break by hand: one parameter on each line, then `needs`, `fails`, and `{` on lines of their own, and a long type argument on its own line between `<` and `>`.

## The version of Blood

The file [[workspace.blood]] is the only place that decides the version. The flake and the setup action of CI read the version and the checksum from it.

The README has the version in a badge, which [[tools/move-blood.sh]] writes together with the pin. The install page links to the file and names no version.

### The move to a new release

The script [[tools/move-blood.sh]] makes a move, for a person and for CI. It writes the pin, then the lock of the packages, because the packages of Blood come from the tag of its release.

Then `blood rewrite` renames in our code what the releases since the last pin renamed. One run covers every release between, so a skipped one needs no move of its own. It changes only Blood code: no manifest and no block of the docs.

Many changes of Blood have no rule that writes them, only a note. The rewrite then leaves a line that does not compile, and a person finishes it.

A person runs it in steps, because all but the first need the new Blood:

```sh
tools/move-blood.sh pin
nix develop -c tools/move-blood.sh lock
nix develop -c tools/move-blood.sh rewrite
```

### The workflow that keeps up

[[.depot/workflows/blood.yml]] looks for a new release every 12 hours, at 02:00 and 14:00 in Sofia. In summer it runs one hour later, because Depot CI reads a schedule in UTC. A move that passes every check of `ci` and all [[development#The published test vectors]] merges by itself, and makes no release of noble-blood.

The checks run code of the new release, so their job can only read. Another job opens the pull request from the branch `blood/update`. It makes the pin itself, and takes only `package.lock` and [[development#The version of Blood#What the workflow accepts from a rewrite|the rewrite]] from the checks. The next run writes that branch again, so nobody pushes to it.

That job then approves the pull request as `olstenlarck` with [[development#Merging#The approval of the release PR|the secret of the release PR]]. It does so only for the commit that it made, and only when no other file changed. Without the secret, the pull request waits with auto-merge on, and the run warns.

The job then waits for the merge, because nobody else looks at a pull request that a check or the queue refused.

A move that fails opens one issue with the failed step and its first errors. Every run updates it, and a run that passes closes it. The workflow writes nothing to the tracker of Blood, because it cannot tell a bug from a wanted change.

### What the workflow accepts from a rewrite

The new release makes the rewrite, so the job with the secrets cannot make it again without running that release. It takes the diff as data and judges it with Git, in `take_rewrite` of [[.depot/blood.sh]].

- **Only Blood code that exists.** Each file is a `.blood` file under `pkg/` that was there before and keeps its mode. So a rewrite cannot touch `.depot/`, `tools/` or `flake.nix`, which run where the secrets are or on a laptop. The docs are not on the list, because a rewrite never changes them.
- **No manifest.** A `package.blood` or `workspace.blood` is refused as a whole, not only a new entry in `caps` or `grants`. Blood does not rewrite manifests, and a rule for each field would miss the next field that gives a right.
- **At most 64 KB of diff.** A larger one is no small rename, and nobody would notice other code in it.

Anything else fails the job, and the issue names the files. So a move that needs a new right goes to a person.

This limits what a bad release can write, and does not prove that the code is right. The compiler of that release builds every project anyway. The rights of a package still bound its code, and the pull request runs every check again.

### The version of AWS-LC

The archives in [[pkg/awslc/package.blood]] are the ones of the package `crypto.awslc` of the pinned Blood. [[tools/awslc-archives.sh]] compares them in `ci / check`, so a move to a Blood with another AWS-LC fails.

A person then makes that move, because the reasons in `tools/ctgrind/awslc.supp` and in [[0006-aws-lc-by-default]] are about one version:

1. Run `bash tools/awslc-archives.sh --update`, and compare the headers and the table of [[docs/guide/implementations.md]] with the new version.
2. Read the source of each function in `awslc.supp` again, and run [[tools/ctgrind.sh]], [[tools/memory.sh]], and [[tools/vectors.sh]].
3. Change the version in `THIRD-PARTY-NOTICES.md` and [[overview#AWS-LC]].

### The disk of a checkout

Blood keeps the packages and the build store of every checkout in `~/.cache/blood/v1`, and nothing in the repo. `git worktree remove` does not delete the store.

So run [[tools/free-store.sh]] in a worktree before you remove it. For a worktree that is already gone, run it in another checkout with the absolute path of the old one:

```sh
bash tools/free-store.sh
bash tools/free-store.sh /path/of/the/old/worktree
```

It deletes the stores that name this path in their file `origin`, also those of `--slot`. The packages and the objects belong to every checkout, so it leaves them. `blood cache prune` limits the objects, and it does not free the store of a removed worktree.

Two checkouts never share a store, so they can run at the same time. In one checkout, `check` and `test` share one, and a cold run of both ends one of them with "source was superseded by a newer owner". `blood --slot check check` has a store of its own.

### Blood on NixOS

NixOS cannot run the released binary, and a patched one refuses the released standard library. So the flake patches the binary and lets it build that library from the source of the same release.

It takes about a minute for each version, and Nix keeps the result for every checkout. CI uses the released binary as it is.

Blood compiles the C code of a fetched package only with headers from folders that it knows. The compiler of nixpkgs has them elsewhere, so the package `crypto.awslc` of Blood does not link there either. The flake makes a folder with a compiler and links to these headers, and sets `BLOOD_CC` to it.

## The tests with both implementations

A test of a package provides `PureBlood`, so `blood test` runs only that. The script [[tools/test-awslc.sh]] runs the same tests with AWS-LC, in a copy where it changes this one line. Both are in `ci / test`.

Blood lets a test provide a layer with C code only when its package has `ffi`, also with `allow_ffi` in `test_deps`. With `ffi` in `pkg/hashes`, each user of pure Blood would have to allow C code. So the script adds it only in the copy.

The other three checks run each algorithm with both implementations in one run. `blood test` also runs the tests in `pkg/awslc`, which hold what no vector shows.

## The check for timing leaks

The script [[tools/ctgrind.sh]] builds a release and runs it in Valgrind, with the secret key and the randomness marked as undefined memory, and for the ciphers also the message. Valgrind then reports each branch and each memory address that depends on them.

The method and its name are from `tools/ctgrind` of Blood. The program [[tools/ctgrind/main.blood]] calls the public API: it reads a key, makes its public key, signs with and without randomness and with the recovery number, and reads two keys that are refused. The randomized signer of AWS-LC runs last, because AWS-LC mixes the key into its generator, and everything random after that is marked too. That also marks the nonce, which the program never sees. It also encrypts and decrypts with each cipher, for lengths that take every path of the native code. For each key agreement, two sides with marked keys agree. PBKDF2 and the [[development#The check for timing leaks#Code that reads memory by the password|other password hashes]] run with a marked password. For each key encapsulation it makes a key, encapsulates, and decapsulates a right ciphertext and forged ones. SLH-DSA signs with three of its fast sets, which have each hash, and only with extra randomness, because without it only a public value takes its place. ML-DSA signs four messages with each set, so that the signer also throws signatures away. RSA, with AWS-LC only, reads a right and a wrong key from their numbers, and signs with both paddings. A new algorithm of our own that handles a secret joins it.

- **Two planted leaks must fail,** one by a branch and one by an address. Else Valgrind sees nothing, and a pass means nothing. The report has to name the function of the leak and its kind, and have no other error. A compiler can remove a branch that only picks a result, and then Valgrind reports the exit code instead. So the planted branch guards a call with an effect, which every LLVM has to keep.
- **AWS-LC and pure Blood.** Everything runs with both. In AWS-LC, [[overview#AWS-LC#What the check for timing leaks allows|a list of functions]] may branch.
- **Two functions of ours may branch,** and `tools/ctgrind/declassify.supp` lists them. [[overview#The curves#The shared code of the curves#Where a secret meets a branch|declassify]] exists in `pkg/curves` and in `pkg/pq`, and its result is a constant for Valgrind. The other one [[overview#The post-quantum algorithms#Where a value becomes public|draws the public matrix of ML-KEM]]. So the packages run as we ship them.
- **One branch for each decryption.** It depends on whether the tag is right, and it is in the native code or in AWS-LC, which have no `declassify`. To suppress that whole function would hide other leaks in it, so the script counts: each decryption gives one error, in the function that opens the ciphertext. One more fails, and so does one in another function.
- **No division.** Valgrind does not report one, so the script looks for the instruction everywhere but in the runtime of Blood. AWS-LC divides in nine functions, by lengths and by public numbers of a curve, and the script names them. Argon2 divides by the number of lanes, also to pick the lane that it reads next. It has to find a planted one.
- **Two processors.** It checks the default build and the one for `BLOOD_CPU=generic`.

It is a part of `ci / test`, so a leak blocks a merge, also a move to a new Blood.

### Code that reads memory by the password

Argon2id after the first half of its first pass, Argon2d, and the second half of scrypt pick the next block of memory by the password. That is their design and no mistake of the code, so Valgrind has to report it, and the check has to allow it.

They run in a run of their own, `passwords`, with the list `tools/ctgrind/passwords.supp`. All other runs go without that list.

- **The list names the functions that pick and read a block,** and nothing around them. So the first and the last steps of both, the comparison, and our own code stay strict. In C, where a whole algorithm can be one function, it allows only the address and no branch, except for one in the function that computes the place.
- **Argon2i runs without the list.** It is the same code, in both implementations, and picks its blocks without the password. So any other leak in the code that fills the memory fails there.
- **The list has to match something.** Else the run did not reach the code, and it fails.

Argon2d is not checked, because every read in it depends on the password. The page [[docs/guide/passwords.md]] tells users what this order can give away.

### What the check cannot see

It watches one run on one machine, and it proves nothing about the paths that this run does not take.

- It runs on x86-64 only. Code for ARM is not checked.
- It does not see how AWS-LC reads an RSA key in PKCS#8. The lengths in that format are public and between the secret numbers.
- The sizes of the secret numbers of RSA are [[overview#AWS-LC#What the check for timing leaks allows|marked as public]].
- Another version of Clang can make other code. CI and the flake have different ones.
- Valgrind does not have the SHA instructions of newer processors, so SHA-256 runs in its version without them. It has no AVX-512 either. AWS-LC picks its code by the processor while it runs, so its versions for newer processors are not checked, such as the ones for AES-GCM and SHA-3.
- An entry in `awslc.supp` hides every branch of its function. A new leak there would show only as a memory address or a division.
- AES runs with the instructions of the processor, so the native version for a processor without them is not checked.
- A build with `--dev` is not checked.

## The search of the memory

The script [[tools/memory.sh]] builds a release, stops it after each call of the public API, and searches all of its memory for secrets. It is a part of `ci / test`, so a secret that stays blocks a merge, also a move to a new Blood.

Everything runs with AWS-LC and with pure Blood. It covers HMAC and HKDF with each hash, PBKDF2 with three hashes, Argon2id, scrypt, each cipher, also after a failed decryption, each signature algorithm, also after a refused key, each key agreement, also with a refused public key, three fast sets of SLH-DSA, each set of ML-DSA, also for the signatures that the signer throws away, each key encapsulation, also for a forged ciphertext, and RSA, also after a refused key and for pure Blood, which refuses every one. It looks for the keys, for the values between the steps that give a key away, and for the message of a cipher.

- **Two programs.** [[tools/memory/calls/main.blood]] makes the calls and computes nothing else with a secret, because that would leave copies of its own. [[tools/memory/search/main.blood]] computes the values, starts the first one, and reads its memory. So the values that it looks for are never in the memory that it searches.
- **Our packages run as we ship them.** The search needs private functions of three packages, so the script adds the files in `tools/memory/values` to the copy of the packages for the search only.
- **The values are right.** The search makes the signature or the shared secret from them and compares it with the one of the public API. For RSA, the script [[tools/memory/rsa_values.mjs]] made the key and the values one time and compared them with OpenSSL. They are in the programs under a mask, so the search does not find them there.
- **It looks for each 8 bytes on their own,** in both byte orders, because the compiler often keeps only a part of a value.
- **What the program still holds has to be there.** A key that is not wiped yet is at exactly one place on the heap. A second copy is a leak, and no copy means that the search sees nothing.
- **Three planted leaks must fail:** one on the stack, one on the heap, and one so deep on the stack that `wipe_stack` does not reach it. The search has to find each at its own place and nowhere else. Three more calls check that `wipe`, `wipe_stack`, and `wipe_deep_stack` remove what the ones on the stack leave.
- **No real secret is near.** The secrets come from their names, the program starts with an empty environment, and the search reads only the program that it started. It writes no dump, and prints the name and the place of a leak, never a value.

A new algorithm with a secret gets a case with the same name in both programs, and its name in the list `CALLS` of the search.

### What the search cannot see

It sees one build on one machine, at the moment after a call. A value in another form than the ones that it computes stays unseen.

- It runs on Linux with x86-64 only, in the default build. Another version of LLVM can make other code: CI has 18, and the flake a newer one.
- Registers are not searched, and nothing wipes them.
- The values are the ones of our own code and of the specifications. AWS-LC computes some of them in another form, such as points in other coordinates and the state of ML-KEM. Such a value stays unseen. So for AWS-LC, the search shows that no key, no message, no shared secret, and no value of the specification stays, and not more.
- A piece that is shorter than 8 bytes is not found.
- The nonce of a randomized signature is not on the list, because AWS-LC draws it and nobody else learns it. So after that call, the search shows only that the key does not stay.
- For HMAC, the state of the hash after the padded key is computed for SHA-256 only. The powers of the hash key of GCM are not computed.
- The numbers inside of the native X25519 are not on the list, only the key, its scalar, and the shared secret.
- AWS-LC hides an RSA signature behind a random number while it makes it, so the powers on the way are not on the list. The numbers of the key, the forms of them that AWS-LC computes, and the two halves of the signature are.
- The noise of ML-KEM and the layers of its transforms are not on the list, only the random bytes before and the result after.
- For ML-DSA, the small secret numbers themselves are not on the list, only the random bytes before and the transforms after. Of their products with the challenge, it has the pairs of negative numbers. The vector `t0` is not there at all, because FIPS 204 does not need it to be secret: a few signatures give it away.
- For Argon2id, it has the first digest and the first two blocks of each lane, which let somebody check a guess fast. It does not have the blocks that are computed from them. For scrypt it has every block.
- For SLH-DSA, it has only the start of the hash chains of the key pairs that do not sign.
- A signature that fails its check is not covered, because no input makes one.

## The published test vectors

The script [[tools/vectors.sh]] runs the complete published files against the public API in a release build, with AWS-LC and with pure Blood, and compares random input with the noble libraries. The tests of the packages hold only a part of these files.

The table in the README has its counts. The page [[docs/guide/vectors.md]] says for users what it runs, what it leaves out, and why.

- **A vector counts one time,** and only when both implementations are right. For RSA, pure Blood is right with `Unsupported`.
- **The program knows no result.** [[tools/vectors/main.blood]] gets one call on each line and answers it. The scripts beside it are in JavaScript and judge the answers, so a mistake in our code cannot hide itself.
- **Each count is pinned.** The file `tools/vectors/expected.json` has them, and a run fails on any other. It also fails when the README or the page has other rows.
- **Each file is pinned** by its checksum in `tools/vectors/pins.json`. The noble libraries come from npm by the checksum of the registry, without an install step, so nothing of them runs before the comparison.
- **It is not a part of `ci / test`,** because it takes longer and depends on servers of others. An error that only it finds shows up in its next run, so run it before you change an algorithm. A move to a new Blood runs it before it merges.

### The cache of the vectors

A file is downloaded only when the cache has no file with its checksum. So a changed pin downloads only that file, and a damaged file is downloaded again.

The folder is `~/.cache/noble-blood/vectors`, and all checkouts share it, because each thread has a new worktree. A file has its checksum as its name, so checkouts with other pins do not disturb each other. Nothing deletes an old file.

In CI, [[.depot/actions/vectors/action.yml]] keeps the folder, with a key from `pins.json`. After a changed pin it starts from the last cache. Each run computes the checksums again, so it trusts no cache. The noble libraries are unpacked again from their checked archives in every run.

### Adding a source

A new algorithm gets a case in `call` of `main.blood`, its sources in `sources.mjs`, and a comparison in `compare.mjs`. A vector that does not fit is left out with a reason, and never skipped in silence.

Then `bash tools/vectors.sh --update` writes `expected.json`, adds the checksums of new URLs to `pins.json`, removes those of URLs that are gone, and prints the rows that the README and the page need. Read the difference of both files before you commit it. The option never writes while a vector fails, and never replaces a checksum that is there.

## The benchmark

The script [[bench/run.sh]] measures the public API in a release build with AWS-LC and in pure Blood, and the noble libraries in Node. The page [[docs/guide/speed.md]] says for users what it measures and how, and has the numbers of one run.

- **It is no check.** A machine of CI has other work at the same time, and a number has no right value to compare with. So nothing runs it, and a person who changes the speed runs it and updates the page.
- **Both sides make the same calls.** [[bench/calls/main.blood]] and [[bench/calls.mjs]] have the same inputs and the same loop. Each run gives the hash of its first result, and the script stops when two of them differ. RSA runs on one side only, with a new key for each run of the script.
- **Each case is a process of its own,** so the compiler of Node sees only one algorithm, as in a program that uses one.
- **The rounds go around all cases,** and the order of the three changes. So a slower minute of the machine meets all of them.
- **ML-DSA signs a fixed set of messages,** because the number of tries depends on the message. The set is from CCTV, and the script pins its checksum. It is downloaded and not in the repo, because CCTV names no license.
- **The script writes the tables of the page.** [[bench/table.mjs]] has the groups, the units, and the factor against noble JS, rounded down. The README has some of the rows, copied by hand. [[website#The tables of speed]] says how the site colors them.

## Workflows

Seven workflows run on Depot CI. Each lists only its own jobs, and a check is named `<workflow> / <job>`.

| Workflow | On | Does |
| --- | --- | --- |
| [[.depot/workflows/ci.yml]] | A pull request and the queue | The checks |
| [[.depot/workflows/preview.yml]] | A pull request, but not the release PR | Deploys the preview, updates it on each push, and deletes it on close |
| [[.depot/workflows/release.yml]] | A push to `master` | Ships the nightly or prod |
| [[.depot/workflows/auto-release.yml]] | Every 12 hours, and by hand | Releases `master` when a user gets something new |
| [[.depot/workflows/blood.yml]] | Every 12 hours, and by hand | Moves the repo to a new release of Blood |
| [[.depot/workflows/vectors.yml]] | Every Monday, a push to `master` that moves Blood, and by hand | Runs [[development#The published test vectors]] |
| [[.depot/workflows/hold.yml]] | A pull request and the queue | Holds a pull request with the label "do not merge" |

A new name of a workflow or a job changes the name of its check, and the branch rules require some of them by name. The required checks are:

- `ci / check`
- `ci / test`
- `hold / label`

The preview is never required.

## Merging

The branch `master` has a merge queue, and the repo has auto-merge. A pull request enters the queue when it is approved and its required checks pass.

The queue runs `ci / check` and `ci / test` again on top of `master`, then lands the pull request. So it needs no rebase before it enters, and no check runs again on `master`: the queue tested the same commit.

The commit on `master` is the commit of the queue, so it lists the jobs of the queue next to the jobs of the release.

The required job of the workflow `hold` fails while the label "do not merge" is on. A label on a pull request that is already in the queue comes too late.

### The jobs of the checks

The name of a new job of the checks joins the list `CHECKS` of [[.depot/workflows/preview.yml]]. A required job is not a matrix, because a skipped matrix does not report the names of its parts.

The release PR runs every check like any other pull request, because nobody reads it before it merges.

### The approval of the release PR

The Depot CI secret `OLSTENLARCK_HQ_PAT` is a GitHub token of `olstenlarck`, the other account of the org. The workflow `auto-release` approves the release PR with it, and `blood` its own pull request, because the branch rules want an approval.

Without the secret, both skip the approval with a warning. This command asks for the value. Only the branch `master` gets it:

```sh
depot ci secrets set OLSTENLARCK_HQ_PAT noble-blood --repo tunnckoCoreHQ/noble-blood --branch master
```

### The cache of the checks

A pull request and the queue read only the caches of their own branch and of `master`, and `master` runs no check.

A cold run of each job takes about a minute, so the jobs keep no cache of Blood.

The other downloads have no cache either, because it would not save time. These are measurements of December 2026:

- **The archive of Blood:** the download of 134 MB takes 0.4 to 1.1 seconds, and a cache restores it in 0.9 seconds.
- **Clang and Valgrind:** apt takes about 6 seconds, and more than half of it unpacks. A cache would save about 2 seconds and needs a pin for each package.
- **The packages of Blood:** the lock has none, so `blood pkg fetch` takes less than 0.1 seconds.

Only [[development#The published test vectors#The cache of the vectors|the test vectors]] have one, because they come from 6 servers of others. The workflow `vectors` runs on `master`, so every branch can read it.

