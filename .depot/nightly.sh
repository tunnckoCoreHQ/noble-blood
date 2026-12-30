#!/usr/bin/env bash
# The nightly of release.yml: the one GitHub prerelease "Nightly" on the tag `nightly`.
#
#   publish   Replaces the prerelease, and moves its tag to the newest commit of `master`. That can be
#             a later commit than the one of this run. So a run that comes late, or that is tried
#             again, never puts back an older commit. A run also repairs what a failed one left.
#   remove    Deletes the prerelease and the tag. Before the first release, because GitHub would start
#             the notes of that release at the tag `nightly`. It does not when an older version has a tag.
#   report    FAILURE. Opens or updates the issue about a nightly that failed.
set -euo pipefail

delete_release() {
  local found id
  found=$(gh api --paginate "repos/$GITHUB_REPOSITORY/releases" --jq '.[] | select(.tag_name == "nightly") | .id')
  for id in $found; do
    gh api -X DELETE "repos/$GITHUB_REPOSITORY/releases/$id"
  done
}

publish() {
  local commit last changes repo=https://github.com/$GITHUB_REPOSITORY notes=$RUNNER_TEMP/notes.md
  git fetch --quiet origin master
  commit=$(git rev-parse FETCH_HEAD)

  last=$(git tag --merged "$commit" --list 'v[0-9]*' --sort=-v:refname | head -n 1)
  # shellcheck disable=SC2016
  changes=$(git log --format='- %s ([`%h`]('"$repo"'/commit/%H))' "${last:+$last..}$commit")

  cat > "$notes" << NOTES
**Noble blood runs red.** A crypto library for [Blood](https://blood-lang.org): hashes, signatures, encryption, key derivation, and post-quantum key exchange.

> [!WARNING]
> **Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC. Inspired by the noble libraries, not affiliated with Paul Miller.

The newest commit of \`master\`, [\`${commit::7}\`]($repo/commit/$commit). Each merge replaces this prerelease and moves the tag \`nightly\`.

## Try it

Add the package to \`deps\` in your \`package.blood\`, and then run \`blood pkg lock\`:

\`\`\`rust
Dep {
    name: "noble_blood.core"
    source: .Git { url: "$repo.git", tag: "nightly", path: "pkg/core" }
    caps: []
}
\`\`\`

Every other package is a \`Dep\` like it. The page [Install]($repo/blob/$commit/docs/guide/install.md) lists them, and says what your \`package.lock\` does when the tag moves.

## Changes since ${last:-the start}

${changes:-None.}
NOTES

  delete_release
  git push --force origin "$commit:refs/tags/nightly"
  gh release create nightly --repo "$GITHUB_REPOSITORY" --verify-tag --prerelease --latest=false --title "Nightly" --notes-file "$notes"
}

remove() {
  local tag
  delete_release
  tag=$(git ls-remote --tags origin refs/tags/nightly)
  if [ -n "$tag" ]; then
    git push origin --delete refs/tags/nightly
  fi
}

report() {
  local failure step errors body=$RUNNER_TEMP/body.md
  failure=$(base64 -d <<< "$FAILURE")
  step=$(head -n 1 <<< "$failure")
  errors=$(tail -n +2 <<< "$failure")

  cat > "$body" << BODY
The workflow \`release\` could not replace the prerelease on the tag \`nightly\`. The release may be gone, or name an older commit.

- **Failed step:** \`${step:-the setup}\`
- **Run:** $DEPOT_JOB_URL

\`\`\`\`text
${errors:-See the log of the run.}
\`\`\`\`

Run the failed job again, or wait for the next merge to \`master\`. Both replace the prerelease from the start. The workflow updates this issue, and closes it when a run passes.
BODY
  bash .depot/land.sh issue noble-blood-nightly "The nightly release failed" "$body"
}

case "${1:-}" in
  publish | remove | report) "$1" ;;
  *)
    echo "Usage: nightly.sh publish | remove | report" >&2
    exit 2
    ;;
esac
