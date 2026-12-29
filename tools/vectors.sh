#!/usr/bin/env bash
# Runs the published test vectors of every source, and compares random input with the noble libraries.
# The page docs/guide/vectors.md says what it does. It needs Node 20.19 or newer and unzip.
#
#   bash tools/vectors.sh            fails when a result is wrong, or when a count is not the one in
#                                    tools/vectors/expected.json, the README, and that page
#   bash tools/vectors.sh --update   writes expected.json and the missing checksums of pins.json, and prints
#                                    the rows that the pages do not have
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

mkdir "$work/pkg"
cp -r "$root"/pkg/* "$root/tools/vectors" "$work/pkg/"
find "$work/pkg" -name '*_tests.blood' -delete
cp "$root/workspace.blood" "$root/package.lock" "$work/"
cd "$work"

blood build --db store --release vectors.main -o vectors
node "$root/tools/vectors/run.mjs" "$work/vectors" "$@"
