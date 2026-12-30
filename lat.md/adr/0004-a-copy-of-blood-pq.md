# A copy of blood-pq

The arithmetic of ML-KEM and the combiner of X-Wing in `pkg/pq` are a copy of files from [blood-pq](https://github.com/thevilledev/blood-pq), at one commit. A script takes them and checks them. It is no dependency, because that would force a right on every user.

## Why it is no dependency

A dependency with a pinned commit was the first choice. The packages of blood-pq ask for `caps: [.Random]`, for functions that draw random bytes and that we never call. We tried it on Blood 0.0.25.

- With `caps: []` in our package, `blood pkg lock` refuses it: "dependency 'mlkem' requires capability '.Random', which exceeds package own caps ceiling".
- With `.Random` in our package, a project outside of the repo that sets its own `caps` does not lock, until it takes `.Random` for itself and grants it to us, although nothing uses it.

That breaks [[0003-randomness-from-the-caller]], where no package of ours has a right.

The copy has two more uses. Blood checks sums for an overflow with a branch, and we have to remove these checks where the numbers are secret. And the functions that we call are private in blood-pq, or give the secrets away in plain arrays.

## What the script does

The script [[pkg/pq/take.ts]] writes [[pkg/pq/taken.blood]], and nobody edits that file. It gets the commit with Git, which checks the content against the hash. Nothing of blood-pq runs.

```sh
bun pkg/pq/take.ts          # writes the file again
bun pkg/pq/take.ts check    # fails when the file is not what the script writes
```

It takes the five files that hold only arithmetic as they are, the inner functions of ML-KEM, and the combiner of X-Wing. It makes two changes. The functions in a list in the script get `@overflow(wrap)`, and every wipe is [[overview#The core#The wipes|the one of our core]].

CI does not run it, because it needs the network and another repo. Run `check` in a review of a change to one of the two files. When a new Blood renames something in the copy, add that rename to the script, so that `check` passes again.

The license of blood-pq is in the header of the copy, and in `THIRD-PARTY-NOTICES.md`.

## Beside AWS-LC

AWS-LC has all three sizes of ML-KEM, and runs them [[0006-aws-lc-by-default|by default]]. The copy is the pure-Blood code, which a target without AWS-LC needs. So it stays.

## When Blood has ML-KEM itself

[A draft for Blood](https://github.com/anomalyco/blood/pull/2605) adds ML-KEM-768 to `std.crypto`, without the other two sizes and without X-Wing. It also has ML-DSA-65, and [[0007-our-own-code-for-ml-dsa]] is about that. The native code replaces the copy for each size that it has, under these conditions:

- It makes the key from the seed, and gives a function for the encapsulation that takes the random bytes. Else our API would change.
- It gives a wrong secret and no error for a forged ciphertext, and it refuses a public key with a number that is not below q.
- It passes the vectors in [[overview#The post-quantum algorithms#The test vectors of the post-quantum algorithms]], the complete files.
- [[tools/ctgrind.sh]] and [[tools/memory.sh]] pass.

X-Wing then takes ML-KEM-768 from there. When all three sizes are native, the script, the copy, and the notice go. The combiner of X-Wing is a few lines and becomes our own.
