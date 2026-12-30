#!/usr/bin/env bash
# Checks that `pkg/awslc` links the same archives of AWS-LC as the package `crypto.awslc` of the Blood in workspace.blood. With
# others, a program that uses both packages would link two versions under one name. CI runs it, so the automatic move to a Blood with
# another AWS-LC fails, and a person looks at that version first. lat.md/development.md says what to do.
#
#   bash tools/awslc-archives.sh            fails when the two differ, and shows how
#   bash tools/awslc-archives.sh --update   writes the ones of Blood
set -euo pipefail
cd "$(dirname "$0")/.."

ours=pkg/awslc/package.blood
commit=$(sed -n 's/^ *\/\/ commit: //p' workspace.blood)
[[ $commit =~ ^[0-9a-f]{40}$ ]] || { echo "error: workspace.blood has no commit" >&2; exit 1; }

theirs=$(mktemp)
trap 'rm -f "$theirs"' EXIT
curl -sSfL --retry 3 --max-time 30 "https://raw.githubusercontent.com/anomalyco/blood/$commit/pkg/crypto/awslc/package.blood" -o "$theirs"

archives() { sed -n '/^ *archives: \[/,/^ *\]$/p' "$1"; }
[ "$(archives "$theirs" | grep -c 'sha256: "[0-9a-f]\{64\}"')" -gt 0 ] || { echo "error: the package of Blood has no archives" >&2; exit 1; }

if [ "${1:-}" = --update ]; then
  { sed '/^ *archives: \[/,$d' "$ours"; archives "$theirs"; sed '1,/^ *archives: \[/d' "$ours" | sed '1,/^ *\]$/d'; } > "$theirs.new"
  cat "$theirs.new" > "$ours"
  rm "$theirs.new"
fi
if ! diff <(archives "$ours") <(archives "$theirs"); then
  echo "error: $ours has other archives of AWS-LC than Blood" >&2
  exit 1
fi
echo "ok: the archives of AWS-LC are the ones of Blood"
