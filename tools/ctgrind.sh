#!/usr/bin/env bash
# Looks for timing leaks with Valgrind: it marks the secret key, the message, and the randomness as
# undefined memory, so Memcheck reports each branch and each memory address that depends on them. It runs all of it with
# AWS-LC and with the pure-Blood code. The page lat.md/development.md says how it works, and the files `*.supp` beside the program
# say why they allow each branch. The file `ctgrind/shim.c` marks the sizes of the numbers of RSA as public.
# It needs Valgrind with its headers, and objdump.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

mkdir "$work/pkg"
cp -r "$root"/pkg/* "$root/tools/ctgrind" "$work/pkg/"
find "$work/pkg" -name '*_tests.blood' -delete
cp "$root/workspace.blood" "$root/package.lock" "$work/"
cd "$work"

# What one run allows beside the two lists of all runs.
allowed=()

# The arguments after the processor go to the program.
run() {
  local cpu=$1
  shift
  BLOOD_RT_NOCACHE=1 BLOOD_RT_SCRUB=1 valgrind --error-exitcode=42 --track-origins=yes \
    --suppressions="$root/tools/ctgrind/declassify.supp" --suppressions="$root/tools/ctgrind/awslc.supp" "${allowed[@]}" "./leaks-$cpu" "$@"
}

# When Valgrind misses a planted leak, it proves nothing about the rest. An error of another kind or in another function,
# such as an exit code that depends on the secret, is no proof either. So the one error has to be the planted one.
check_control() {
  local cpu=$1 leak=$2 kind=$3 log=$1-$2.log status=0
  run "$cpu" "$leak" > "$log" 2>&1 || status=$?
  if [ "$status" -ne 42 ] || ! awk -v name="$cpu" -v leak="leak_by_$leak" -v kind="$kind" '
    index($0, kind) { first = 1; next }
    first { first = 0; found += index($0, leak) > 0 }
    / ERROR SUMMARY: / { sub(/.*SUMMARY: /, ""); errors = $1 }
    END {
      if (found != 1 || errors != 1) { exit 1 }
      print name ": found " leak ": " kind
    }' "$log"; then
    echo "error: Valgrind did not find only the planted leak by $leak, built for $cpu, status $status" >&2
    cat "$log" >&2
    exit 1
  fi
}

check_all() {
  local cpu=$1 implementation=$2 log=$1-$2-all.log
  if ! run "$cpu" all "$implementation" > "$log" 2>&1; then
    echo "error: a leak with $implementation, built for $cpu" >&2
    cat "$log" >&2
    exit 1
  fi
}

# A decryption branches one time, on whether the tag is right, and the caller learns that anyway. The
# native code and AWS-LC do it in these functions and have no `declassify`. A suppression of them would hide other leaks
# there, so the check counts: each
# decryption gives one error, all of them there, and one more anywhere is a leak.
check_ciphers() {
  local cpu=$1 implementation=$2 log=$1-$2-ciphers.log status=0
  run "$cpu" ciphers "$implementation" > "$log" 2>&1 || status=$?
  if [ "$status" -ne 42 ] || ! awk -v name="$implementation, $cpu" '
    / decryptions ran$/ { ran = $1 }
    / (Conditional jump|Use of uninitialised|Syscall param|Invalid )/ { first = 1; next }
    first { first = 0; if (!/std\.crypto\.(gcm_open_hw|gcm_open_precomputed|chacha20_poly1305_open_into)|: (chacha20_poly1305|aead_aes_gcm)_open_gather/) { elsewhere++ } }
    / ERROR SUMMARY: / { sub(/.*SUMMARY: /, ""); errors = $1 }
    END {
      print name ": " ran + 0 " decryptions, " errors + 0 " branches"
      exit !ran || errors != ran || elsewhere > 0
    }' "$log"; then
    echo "error: a cipher branches on more than whether the tag is right, with $implementation, built for $cpu, status $status" >&2
    cat "$log" >&2
    exit 1
  fi
}

# Argon2id and scrypt read memory in an order that depends on the password. `passwords.supp` allows that in the functions that do it,
# and only in this run. When it allows nothing, the run did not reach them.
check_passwords() {
  local cpu=$1 implementation=$2 log=$1-$2-passwords.log
  local allowed=(--suppressions="$root/tools/ctgrind/passwords.supp")
  if ! run "$cpu" passwords "$implementation" > "$log" 2>&1 || ! grep -q 'ERROR SUMMARY: 0 errors .*(suppressed: [1-9]' "$log"; then
    echo "error: a password hash leaks at another place than its design does, with $implementation, built for $cpu" >&2
    cat "$log" >&2
    exit 1
  fi
}

# Memcheck does not report a division, whose time depends on its numbers too. The compiler can move our code into a function of
# any package, so the scan covers all but the runtime of Blood. The planted one has to show up. In AWS-LC only these functions
# divide: they work with lengths and with the public numbers of a curve. Argon2 also takes the lane of a block with a division. In Argon2id,
# that lane comes from the password, and the address that it reads tells it anyway.
# In our code for RSA, only the look for CVE-2017-15361 in the public `n` divides.
check_divisions() {
  objdump -d --no-show-raw-insn "leaks-$1" | awk -v cpu="$1" '
    /^[0-9a-f]+ </ {
      name = $2
      inside = name !~ /blood\$std\.rt\.|<__blood_/
      functions += inside
      lengths = name ~ /<(shake(128|256)_squeeze|noble_blood_sha2_blocks|anomaly_awslc_(SHAKE_Squeeze|HKDF_expand|OPENSSL_lh_retrieve|BN_div|bn_mod_u16_consttime|BN_mod_exp_mont_consttime|EVP_PBE_scrypt)|anomaly_argon2_(ctx|index_alpha|fill_segment))(\.part\.0)?>/ || name ~ /noble_blood\.rsa\.is_roca\$/
    }
    # Our own: the settings of scrypt, and the sizes and the lane of Argon2, whose two functions the compiler often makes one of.
    inside && $2 ~ /^i?div/ && name ~ /<blood\$(noble_blood\.hashes_noble_blood\.hashes\.scrypt_|std\.crypto\.a2_(core|run_with_mem)\$)/ { next }
    inside && $2 ~ /^i?div/ && name ~ /leak_by_division/ { planted++; next }
    inside && !lengths && $2 ~ /^i?div/ { print "error: a division in " name; divisions++ }
    END {
      print cpu ": " functions + 0 " functions, " divisions + 0 " divisions"
      if (!planted) { print "error: the scan did not find the planted division" }
      exit !planted || divisions > 0
    }'
}

# x86-64-v3 is what Blood builds by default, and generic is what an older processor needs.
cpus="x86-64-v3 generic"

build() { BLOOD_CPU=$1 blood build --db "store-$1" --release --symbols ctgrind.main -o "leaks-$1"; }

checks=()
start() { "$@" & checks+=($!); }
finish() {
  local failed=0 check
  for check in "${checks[@]}"; do wait "$check" || failed=1; done
  checks=()
  [ "$failed" -eq 0 ] || exit 1
}

for cpu in $cpus; do start build "$cpu"; done
finish
for cpu in $cpus; do
  start check_control "$cpu" branch "Conditional jump or move depends on uninitialised value"
  start check_control "$cpu" address "Use of uninitialised value"
  start check_divisions "$cpu"
  for implementation in AWS-LC pure-Blood; do
    start check_all "$cpu" "$implementation"
    start check_ciphers "$cpu" "$implementation"
    start check_passwords "$cpu" "$implementation"
  done
done
finish
echo "ok: no branch, no memory address, and no division depends on a secret"
