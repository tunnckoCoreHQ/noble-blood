# Release

Blood has no package registry, so a release is a Git tag and a GitHub release. The version is the one in [[pkg/core/package.blood]], and every package has the same one.

The script [[.depot/plan.sh]] picks the channel of a push to `master`. The push is `prod` when it changes that version to one that has no tag yet, and [[.depot/workflows/release.yml]] then makes the tag `v<version>`. Every other push is `nightly`: it deploys the nightly site and replaces [[release#The nightly prerelease]].

The push that adds `pkg/core/package.blood` changes no version, so it is `nightly` too.

A repo without a release has no tag. The script then asks the remote, and stops only when the remote has release tags and the checkout has none. Every version would look new there, and a push could ship prod by mistake.

The notes of a release start with what noble-blood is and the warning about production. The list of the merged pull requests follows.

## The nightly prerelease

A nightly is one GitHub prerelease with the title "Nightly" on the tag `nightly`, never "latest". The script [[.depot/nightly.sh]] deletes it, moves the tag, and creates it again.

Its notes open like those of a release. Then they have the commit, how to add a package, and the commits since the last release, or since the start.

- **No tag with a version.** A tag such as `v0.1.0-nightly` would match the `v[0-9]*` of [[.depot/plan.sh]] and [[.depot/auto-release.sh]], and end the wait for the first release.
- **The newest commit of `master`,** not the commit of the run. Runs can end in another order, and Depot CI drops a waiting run when another one comes. So any run that comes last leaves the right commit. It can be a commit whose site is not deployed yet.
- **A failure opens one issue,** because nobody watches `master`, and a run can stop between the delete and the create. Any later run starts from the beginning and repairs it. So does the failed job when somebody runs it again.
- **The first release removes it.** GitHub starts the generated notes of a first release at the tag `nightly`, and they would lose almost every change. The next merge makes the nightly again. With an older version tag, GitHub starts there, so later releases leave the nightly alone.

A moved tag makes the `package.lock` of a project invalid on a machine that does not have the packages yet. So the page [[docs/guide/install.md]] offers the tag only to try something out.

## The first release

No schedule makes the first release. While the repo has no release tag, [[.depot/workflows/auto-release.yml]] ends green and says why. So nothing ships before a person decides that there is something to release.

That person merges a pull request that changes the version in every `pkg/*/package.blood`, for example to `0.1.0`. It also changes the `Dep` of `docs/guide/install.md` from `branch: "master"` to `tag: "v0.1.0"`, and removes the sentences there and in the README that say there is no release.

The merge makes the tag and the GitHub release. From then on the releases are automatic.

## The automatic release

After the first release, [[.depot/workflows/auto-release.yml]] releases `master` every 12 hours, at 03:00 and 15:00 in Sofia. In summer it runs one hour later, because Depot CI reads a schedule in UTC.

Each run comes one hour after a run of [[.depot/workflows/blood.yml]]. So a move to a new Blood is normally merged by then, and there is time to fix and merge one that failed.

Nobody forces a release in between unless the user asks for one. Then this command starts it:

```sh
depot ci dispatch --repo tunnckoCoreHQ/noble-blood --workflow auto-release.yml --ref master
```

Any run can release what is on `master`. So a pull request that must wait for others keeps the label "do not merge", and half a change never lands there.

### Hold the release

An open issue with the label "hold release" holds every automatic release, for a series of pull requests that belong together.

The run then releases nothing, ends green, and prints the number and the title of the issue. After somebody closes the issue, the next run releases what waits.

The hold is an issue and not a setting, because its text says who waits for what, and everybody sees it in the list. A run that cannot read the issues fails, so it never misses a hold. The label does not stop a release PR that is already open: that one needs the label "do not merge".

### What makes a release

A run releases only when a commit since the last tag changed something that a user gets. Else it ends green, and its log says why.

- These paths count: `pkg`, `docs`, `site`, and `README.md`. The version of Blood in `workspace.blood` counts too.
- Tests do not count, also inside those folders: the files `*_tests.blood` and the folders `testdata`.
- Nothing else counts, such as CI, `lat.md`, and `tools`.

Only the commits that count decide the version. A `feat` or a breaking change raises the minor version, and anything else the patch.

### The release PR

The workflow opens the release PR from the branch `release/master`, approves it with the same step as [[development#The version of Blood#The workflow that keeps up|the move to a new Blood]], and waits for the merge and for the GitHub release. A release PR that is still open gets the new commit, so there is never a second one.

Without the secret `OLSTENLARCK_HQ_PAT` the run does not approve it. The release PR then waits for an approval, and the run ends green with a warning.

The label "do not merge" on the release PR holds the release, and the run then ends without a failure. Any other failure opens or updates one issue, and the next good run closes it.

A version that has no tag is a failure too: then [[.depot/workflows/release.yml]] stopped after the merge. Run it again before the next release.
