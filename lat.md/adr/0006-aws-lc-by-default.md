# AWS-LC by default

`noble_blood` runs an algorithm with AWS-LC wherever AWS-LC has it, and the pure-Blood code is the option. The program says which of the two in one line of `main`. This replaces the last rule of [[0001-one-api-over-any-implementation]].

The reason is trust. AWS-LC is a mature library that large services run, and nobody audited the crypto of Blood or ours. Blood made the same choice for its own packages with [the package crypto.awslc](https://github.com/anomalyco/blood/pull/12067). The user of this project decided it.

The other three rules of that page stay, and so do the interfaces and the names of the algorithms. It is a breaking change, because each function that runs an algorithm now needs `noble_blood.core.Crypto`.

## What a user writes

A program has one `Dep` with `allow_ffi: true` for `noble_blood.awslc`, and one line in `main`: `provide { noble_blood.awslc.AwsLc }`. Every function on the way says `needs { noble_blood.core.Crypto }`.

We tried shorter forms on Blood 0.0.28, in projects outside of the repo that fetch the packages from Git:

- **A `needs` on a method of a trait** does not compile: "traits are strictly pure". So the types of the algorithms cannot call AWS-LC, and a call without any `needs` is not possible. The free functions ask the service, and hand it the name that `algorithm()` of the type gives.
- **A service with a default layer** works, and then `main` needs no `provide`. But the default has to be in the package of the service, so the C code would be in `noble_blood.core`. Then `blood pkg lock` refuses pure Blood without `allow_ffi: true`, and no build for WebAssembly works, not even with pure Blood. So there is no default, and a program without a choice does not compile.
- **The package `crypto.awslc` of Blood** has 10 operations. With it, we would still need a package of our own for all else, and a program would need a `Grant` for the one of Blood too. So ours calls AWS-LC itself for everything, from the same archive.

## Nothing changes in silence

A call that runs in AWS-LC never runs other code for the same task because it failed or because a target has no archive.

- **`Crypto.runs(task, algorithm)` is the only place that decides.** Its answer depends on nothing else, and a test holds the whole table.
- **A failure inside of AWS-LC traps.** It happens without memory, and nothing goes on with the other code. Argon2 and scrypt need so much memory that they give an error in place of the trap, see [[0008-the-reference-code-of-argon2]].
- **A target without an archive does not build,** and the error of Blood names `noble_blood.awslc`.
- **`Hash.start` is now `Hash.start_pure`.** It ran the code of Blood, and it would still compile and do so in a program with AWS-LC. Now such code does not compile, and the new name says what it is. `Hasher` takes its place.

Blood sets one limit. Every function can `provide` a layer, so a dependency of a program can pick `PureBlood` for its own calls, and nothing shows that in `main`. We found no way to forbid it. The docs say so, and no package here does it.

## The pure-Blood code

It is the methods of the traits, as before, and the layer `PureBlood` only says that nothing else runs. It stays complete but for RSA, and it runs every other test and every other check that AWS-LC runs. [[0009-rsa-only-in-aws-lc]] is the exception.

It is needed for WebAssembly and other targets without an archive, for projects that allow no C code, and to compare the two. An algorithm of a user is pure Blood too, because its traits allow nothing else.

A method of a trait cannot ask for the service, so code there that hashes calls `pure_hash` and `pure_hmac`. So the algorithms that stay ours also run their hashes in pure Blood.

## What stays ours, and why

AWS-LC 5.19.0 has no public function for Schnorr, for public key recovery, for X-Wing, and for SLH-DSA. X-Wing runs its parts with AWS-LC. The archive has internal functions for three sets of SLH-DSA, without a header, and we do not call them.

**ECDSA signs in our code.** Our signatures are deterministic, with the nonce of RFC 6979, and AWS-LC draws a random one. Its only function that takes a nonce has the name `ECDSA_sign_with_nonce_and_leak_private_key_for_testing`, and its header says that it must not be used outside of tests. The other ways were rejected:

- **To call it anyway.** Its code is the same as the one of the normal signer in this version. But the header promises the opposite, so a later version can change it, and no test of ours would see that.
- **To sign with a random nonce.** Our signatures would change with each call, and a package without a right to randomness would draw random bytes.
- **To multiply the point with AWS-LC and do the rest ourselves.** The numbers that give the key away would still be in our code.

The verification of ECDSA and the public keys run with AWS-LC.

**The randomized signer is a second function.** `sign_randomized` does not promise the same bytes, so over P-256 and P-384 AWS-LC runs it, with its own random nonce. The user of this project decided it, because a server that signs tokens waited 40 times as long for a promise that it does not need. `sign` keeps its promise, its bytes, and its check. What the new function does and leaves out is in [[overview#AWS-LC#The randomized signer of ECDSA]].

**ML-DSA signs in our code too,** for the same reason. `sign` promises the same bytes each time, and every function of AWS-LC with a header draws 32 random bytes inside. The archive has `ml_dsa_44_sign_internal`, and the same for the other two sets, which take these bytes. They have no header, so we do not call them, as for SLH-DSA.

AWS-LC has the rest in its public headers: the key pair from the seed, the public key, and the verification with an empty context. So these run with AWS-LC.
