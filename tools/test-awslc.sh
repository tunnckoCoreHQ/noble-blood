#!/usr/bin/env bash
# Runs the tests of the packages with AWS-LC. In the repo they provide `PureBlood`, so `blood test` runs only that. This
# script changes the one line in a copy, because Blood lets a test provide AWS-LC only when its package may have C code, and
# then each user would have to allow it too. Arguments go to `blood test`. The page lat.md/development.md says more.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

cp -r "$root/pkg" "$root/workspace.blood" "$root/package.lock" "$work/"
cd "$work"

# The core has no algorithm, and `awslc` needs it, so its tests stay as they are. RSA runs with AWS-LC only, so its tests are in `awslc`,
# and the ones in `rsa` say what pure Blood answers.
for package in ciphers curves hashes pq; do
  manifest=pkg/$package/package.blood
  sed -i -E 's/^( *)deps: \[/\1ffi: Ffi {}\n&Dep { name: "noble_blood.awslc", caps: [], allow_ffi: true }, /' "$manifest"
  sed -i 's/"noble_blood.hashes", caps: \[\]/&, allow_ffi: true/' "$manifest"
  grep -q 'noble_blood\.awslc' "$manifest" || { echo "error: $manifest has no line with deps" >&2; exit 1; }
  find "pkg/$package" -name '*_tests.blood' -exec sed -i 's/provide { noble_blood\.core\.PureBlood }/provide { noble_blood.awslc.AwsLc }/' {} +
done
if grep -rn 'PureBlood' pkg/ciphers pkg/curves pkg/hashes pkg/pq; then
  echo "error: these lines still run the pure-Blood code" >&2
  exit 1
fi

blood --db store test pkg/ciphers pkg/curves pkg/hashes pkg/pq "$@"
