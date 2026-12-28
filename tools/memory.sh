#!/usr/bin/env bash
# Looks for secrets that stay in memory after a call: it builds a release, stops it after each call, and
# searches its memory for the keys and for the values between the steps. The page lat.md/development.md says how it
# works. It runs on Linux with x86-64, and prints the name and the place of a leak, never a value.
set -euo pipefail
ulimit -c 0

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# Two programs with a copy of the packages each. Only the one that searches gets the files with the private
# values, so the packages in the other one are the ones that we ship.
for program in calls search; do
  mkdir -p "$work/$program/pkg"
  cp -r "$root/pkg/core" "$root/pkg/hashes" "$root/pkg/curves" "$root/pkg/ciphers" "$root/pkg/pq" "$root/tools/memory/$program" "$work/$program/pkg/"
  cp "$root/tools/memory/shim.c" "$work/$program/pkg/$program/"
  cp "$root/workspace.blood" "$root/package.lock" "$work/$program/"
  find "$work/$program/pkg" -name '*_tests.blood' -delete
done
cp "$root/tools/memory/values/curves.blood" "$work/search/pkg/curves/memory_values.blood"
cp "$root/tools/memory/values/ciphers.blood" "$work/search/pkg/ciphers/memory_values.blood"
cp "$root/tools/memory/values/pq.blood" "$work/search/pkg/pq/memory_values.blood"

for program in calls search; do
  (cd "$work/$program" && blood build --db store --release --symbols "memory_$program.main" -o program) > "$work/$program.log" 2>&1 &
  builds[$!]=$program
done
for build in "${!builds[@]}"; do
  wait "$build" || { cat "$work/${builds[$build]}.log" >&2; exit 1; }
done

env -i "$work/search/program" "$work/calls/program"
