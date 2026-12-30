# The film

A film of 101 seconds about noble-blood, written in Blood with [Bloodshot](https://github.com/anomalyco/bloodshot). It has a cut in 1920x1080 and one in 1080x1920, both at 60 frames a second.

Bloodshot has its own version of Blood, so nothing here belongs to the workspace of this repo.

## The scenes

The music has 100 beats a minute, and every cut is on a beat. The beats are in `noble_film.blood`.

| Seconds | Scene |
| --- | --- |
| 0 | The crown in 3D, then "Noble blood runs red." |
| 7 | A function forgets to wipe its key, the compiler refuses it, and `defer key.wipe()` makes it pass |
| 24 | LLVM dropped a wipe, ours holds, it goes 128 KB deep, and CI searches the memory |
| 40 | One flipped bit while signing: 253 keys given away, then 0 |
| 51 | The same call with another type, then all the algorithms |
| 65 | One line picks AWS-LC or pure Blood, and the bytes stay |
| 73 | One mark for each of the 33,996 test vectors, the random inputs, and the check for timing leaks: a marked key, a planted leak, and our code |
| 92 | The crown, the name, the address, and the note |

## Make it

Use Bloodshot at the commit `703ceeb`, after its own setup.

```sh
film/build.sh ../bloodshot noble_crown
cd ../bloodshot
mkdir -p assets/noble/plates
./target/noble_crown --no-audio --crf 7 -o assets/noble/plates/track-wide.mp4
./target/noble_crown --no-audio --crf 7 --set front=true -o assets/noble/plates/front-wide.mp4
../noble-blood/film/slow.sh assets/noble/plates/track-wide.mp4
../noble-blood/film/build.sh . noble_film
./target/noble_film --lint --json
./target/noble_film --no-verify -o noble-blood.mp4
```

`slow.sh` slows the first plate down, and says why.

For the vertical cut, add `--set tall=true` to each of these, and name the plates `track-tall.mp4` and `front-tall.mp4`. Without the plates the film renders with black in their place.

The lint finds no text or shape that is cut off, overlaps, or has too little contrast. It does report letters and marks that appear in one frame, because they are typed or light up on a beat. So the render has `--no-verify`.

Then check the file itself, because only it has the plates: `./scripts/bloodshot qa --video noble-blood.mp4 --check-audio --strict-peak`. More than 3 flashes in a second fail.

## What it claims, and from where

Change a number in the film when its source changes.

| In the film | Source |
| --- | --- |
| "rejected linear_not_consumed: linear value `key` must be consumed before scope exit", "error: 1 definition(s) refused", "ok: check" | The output of `blood check` of Blood 0.0.28 for `program/forgot.txt` and `program/sign.blood`. The film leaves out the `[access]` before it, the places, and the hint. |
| "LLVM 18 to 20 saw no effect, and dropped the call. The nonce stayed on the stack." | `lat.md/overview.md`, "The wipes": the nonce of ECDSA. The bytes are the real stack of `program/stack` after it left a made-up nonce there and wiped nothing. They are not from a build where LLVM dropped the call. The zeros after the wipe are drawn. |
| "Our wipe has an effect that LLVM keeps", `wipe_stack()` 64 KB, `wipe_deep_stack()` 128 KB | `lat.md/overview.md`, "The wipes", and `pkg/core/wipe.blood` |
| "CI stops a release build after each kind of call, and searches its memory", "We plant two leaks to test the search" | `lat.md/development.md`, "The search of the memory" |
| "528 searches after calls of 37 kinds, each with both implementations, found only the planted leaks" | The output of `tools/memory.sh` |
| "253 of 4,800 runs gave the key away", "0 of 6,000", "987 refused, none given out", "Each signature is made twice and compared" | `lat.md/overview.md`, "The signer makes each signature twice", for ML-DSA-44. Which marks light up is random. |
| The calls with another type | `program/reel.blood`, which compiles |
| The names of the algorithms | The README and `docs/guide` |
| The output with AWS-LC and with pure Blood | `program/main.blood`, run with each. The lines are cut after 16 bytes. |
| The 13 sources and 33,996 test vectors, right with both | The first table of the README. The film adds its rows up. |
| 154,866 random inputs with the same results as the noble libraries | The second table of the README, added up |
| "Valgrind follows the key", "The key is marked as secret", the first bytes of the key | `lat.md/development.md`, "The check for timing leaks", and `run_signer` in `tools/ctgrind/main.blood` |
| `table[(secret[0].black_box() & 63).to_u64()]`, "A planted leak: found", "Use of uninitialised value of size 8" | `leak_by_address` there, and what Valgrind prints for it. The bars are a drawing. |
| "In our code, it found no leak", "ERROR SUMMARY: 0 errors from 0 contexts" | What Valgrind prints for `all` with pure Blood and with AWS-LC, in the default build. The ciphers run apart: each decryption gives one error, for whether the tag is right, and the script counts them. |
| "Checked on x86-64. Allowed places are on a list, each with its reason." | `declassify.supp` and `awslc.supp` in `tools/ctgrind`. The page `lat.md/development.md` says what else the check cannot see. |
| "Pre-alpha. Not audited. Not for production." | The README |

## Fonts

The fonts in `fonts` are Besley, Libre Franklin, and IBM Plex Mono, under the SIL Open Font License beside them. Besley and Libre Franklin are cut to one weight. The film makes its music and its sounds itself.
