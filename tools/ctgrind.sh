#!/usr/bin/env bash
# Looks for timing leaks with Valgrind: it marks the secret key and the randomness as undefined memory,
# so Memcheck reports each branch and each memory address that depends on them. The page
# lat.md/development.md says how it works. It needs Valgrind with its headers, and objdump.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

mkdir "$work/pkg"
cp -r "$root/pkg/core" "$root/pkg/hashes" "$root/pkg/curves" "$root/tools/ctgrind" "$work/pkg/"
find "$work/pkg" -name '*_tests.blood' -delete
cp "$root/workspace.blood" "$root/package.lock" "$work/"
cd "$work"

run() {
  BLOOD_RT_NOCACHE=1 BLOOD_RT_SCRUB=1 valgrind --quiet --error-exitcode=42 --track-origins=yes \
    --suppressions="$root/tools/ctgrind/declassify.supp" ./leaks "$@"
}

# x86-64-v3 is what Blood builds by default, and generic is what an older processor needs.
for cpu in x86-64-v3 generic; do
  BLOOD_CPU=$cpu blood build --db store --release --symbols ctgrind.main -o leaks

  # The controls: when Valgrind misses a planted leak, it proves nothing about the rest.
  for leak in branch address; do
    status=0
    run "$leak" > log 2>&1 || status=$?
    if [ "$status" -ne 42 ]; then
      echo "error: Valgrind did not find the planted leak by $leak, status $status" >&2
      cat log >&2
      exit 1
    fi
  done
  run all

  # Memcheck does not report a division, whose time depends on its numbers too. The compiler can move
  # our code into a function of any package, so the scan covers them all. The planted one has to show up.
  objdump -d --no-show-raw-insn leaks | awk '
    /^[0-9a-f]+ </ { name = $2; inside = name ~ /noble_blood|ctgrind|std\.crypto/; functions += inside }
    inside && $2 ~ /^i?div/ && name ~ /leak_by_division/ { planted++; next }
    inside && $2 ~ /^i?div/ { print "error: a division in " name; divisions++ }
    END {
      print functions + 0 " functions, " divisions + 0 " divisions"
      if (!planted) { print "error: the scan did not find the planted division" }
      exit !planted || divisions > 0
    }'
done
echo "ok: no branch, no memory address, and no division depends on a secret"
