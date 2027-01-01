#!/usr/bin/env bash
# Measures the speed of noble-blood with AWS-LC and in pure Blood, and of the noble libraries, on one core of this
# machine. The page docs/guide/speed.md says how, and has the numbers of one run. It is no check of CI.
#
#   nix develop -c bash bench/run.sh                 prints the tables
#   nix develop -c bash bench/run.sh <file>          also writes every round into this file as JSON
#
# It runs on Linux and needs Node 20.19 or newer. BENCH_CORE picks the core, and BENCH_ROUNDS the number of rounds.
# BENCH_ONLY repeats single rows, such as "SHA-256 64,X25519 agree".
# Close other programs first.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

mkdir "$work/pkg"
cp -r "$root"/pkg/* "$work/pkg/"
cp -r "$root/bench/calls" "$work/pkg/bench_calls"
cp -r "$root/bench/small/awslc" "$work/pkg/small_awslc"
cp -r "$root/bench/small/pure" "$work/pkg/small_pure"
find "$work/pkg" -name '*_tests.blood' -delete
cp "$root/workspace.blood" "$root/package.lock" "$work/"

for program in bench_calls small_awslc small_pure; do
  (cd "$work" && blood build --db store --release "$program.main" -o "$program") >&2
done
node "$root/bench/run.mjs" "$work" "$@"
