# Overview

One crypto API for Blood. Users write against our types, and underneath runs AWS-LC, or the pure-Blood code: the native `std.crypto`, a copy of another package, or our own.

The rules that let us replace an implementation are in [[0001-one-api-over-any-implementation]], and why AWS-LC is the default is in [[0006-aws-lc-by-default]].

Blood is pre-alpha, and nobody audited its cryptography or this library, also not the calls of AWS-LC. AWS-LC by itself makes no audited library of this one. So every page for users says that nobody should use it in production.

The README, the docs, `llms.txt`, and the notes of a release open with what noble-blood is. The warning follows, and it ends with the note about the noble libraries. The description of the repo on GitHub and the meta description of the site say only what it is.

## The parts

The folder `site` builds the landing page and the docs from `docs`. The other parts are what the repo ships.

| Part | What it is |
| --- | --- |
| `pkg/core` | The package `noble_blood.core`: the interfaces, the secret key, and the errors that the other packages share. |
| `pkg/awslc` | The package `noble_blood.awslc`: the layer `AwsLc`, which runs the algorithms of the other packages with AWS-LC. It is the only one with C code. |
| `pkg/ciphers` | The package `noble_blood.ciphers`: AES-GCM, ChaCha20-Poly1305, and XChaCha20-Poly1305. |
| `pkg/curves` | The package `noble_blood.curves`: signatures over elliptic curves: Ed25519, ECDSA over P-256 and P-384, and ECDSA with public key recovery and Schnorr over secp256k1. Key agreement: X25519, and ECDH over P-256 and secp256k1. |
| `pkg/hashes` | The package `noble_blood.hashes`: SHA-2, SHA-3, and Keccak-256, with HMAC and HKDF over any hash, and the password hashes Argon2, scrypt, and PBKDF2. |
| `pkg/pq` | The package `noble_blood.pq`: post-quantum key encapsulation with ML-KEM and X-Wing, and post-quantum signatures with ML-DSA and SLH-DSA. |
| `pkg/rsa` | The package `noble_blood.rsa`: RSA signatures, which run with AWS-LC only. It has no C code. |
| `bench` | The benchmark, see [[development#The benchmark]]. |
| `docs` | The documents for users and their agents. |
| `site` | The site, which publishes `docs` under `/docs`. |

### What each package holds

`pkg/core` itself has no algorithm: the ones that prove its interfaces are in its tests.

The packages are separate, because Blood checks a whole package, so a project approves the rights of code that it never calls.

### The names of the packages

Each package is named `noble_blood.<folder>`, such as `noble_blood.core` in `pkg/core`, and its namespace is the same.

The prefix is never only `noble`, because that name stands for the libraries of Paul Miller, and this repo has no part in them. It has an underscore, because a namespace cannot hold the hyphen of `noble-blood`.

Blood reserves the name `core`. A package called `core` passes `blood check` in this workspace, but `blood pkg lock` refuses it in every project outside. Blood also lets a fetched package use only its own name as namespace, so all packages have the prefix.

## The core

The package `noble_blood.core` lets generic code work with any algorithm. A type names the algorithm, such as in `hmac<Sha256>(key, data)`.

### The interfaces

The traits in [[pkg/core/hash.blood]], [[pkg/core/keyed.blood]], [[pkg/core/signer.blood]], [[pkg/core/aead.blood]], [[pkg/core/kem.blood]], and [[pkg/core/key_agreement.blood]] say what an algorithm supplies. Free functions beside them, such as `hash`, `sign`, and `decrypt`, are what a caller uses.

They are two things because the free functions check the lengths, once for every algorithm, and then ask the service `Crypto` whether the picked implementation runs the algorithm. The methods of the traits are only the pure-Blood code.

As default methods of the trait, an implementation could replace them and lose the check. So `verify` answers false for a wrong length before any implementation sees it.

An interface for another kind of algorithm comes with the first real algorithm that needs it, so that we do not guess its shape.

Blood shapes the traits in these ways:

- A trait has no associated types, so generic code cannot name the length of a digest or a signature. The traits write into a slice, and the free functions return a `Vec<u8>`. A package can also have a function for one algorithm that returns an array.
- A `requires` of a trait cannot call a method of the trait. So the length of an `out` is a rule in the comment, and a wrong one traps in the implementation.
- A method of a trait cannot ask for a service. So it cannot reach AWS-LC, and the free functions choose, see [[overview#The core#The picked implementation]].
- A trait cannot extend another one, so the length and the check of a secret key are in `Keyed`, beside `Signer`, `Aead`, `Kem`, and `KeyAgreement`. A `SecretKey` needs only `Keyed`, and code that also makes the key names both. A type parameter with two traits has to name the trait in each call of a method, such as `Keyed.secret_key_len<S>()`.
- A trait cannot ask that its type owns its data. For Blood, a state from `Hash.start_pure` could be a view of constant data, and it refuses to change one. So each generic function that starts a hash, or calls one that does, has the bound `std.Storable` beside `Hash`, also the functions of a user. Blood decides that bound from the fields, so an implementation of `Hash` writes nothing for it.

### The picked implementation

The service `Crypto` in [[pkg/core/crypto.blood]] is what a program provides. Its layers are `AwsLc` in `pkg/awslc`, and `PureBlood` beside it. The reasons are in [[0006-aws-lc-by-default]].

- **It gets the name of the algorithm,** and not its type, because an operation of a service cannot be generic. The method `algorithm()` of each trait gives it, and an algorithm of a user has the name `Other`.
- **It gets the lengths checked and the key as bytes.** In this library, only the free functions call it. But every program can call it directly, so the layer `AwsLc` and its C code check the lengths too, because a wrong one would be an error in memory there.
- **`PureBlood` holds no code of an algorithm.** It answers `runs` with false, and each other function in it traps, because no caller gets there.
- **`supports` is the question of a user.** `runs` is false for two reasons: the pure-Blood code does it, or nothing does. Only the second one is an error, `Unsupported`, and today only [[overview#RSA]] gives it.

### A running hash

`Hasher` in [[pkg/core/hash.blood]] is a hash for input in parts. It holds the state of the pure-Blood code, or bytes that only the picked implementation can read.

The bytes come from [[pkg/awslc/running_hash.blood]]. They are never a pointer to C, because every caller of the service could then pass a wrong one, and safe code could write anywhere.

- **SHA-2** has its words, the number of bytes, and the rest of a block. The struct of AWS-LC with the words is in its public header.
- **SHA-3 and Keccak-256** have all of the input. AWS-LC has a running state for them only behind a pointer. A large input in parts costs its size in memory, and the docs say so.

### Encrypting and decrypting

The trait in [[pkg/core/aead.blood]] is for a cipher that authenticates. An algorithm that only encrypts gets no interface, because nobody notices a change of its ciphertext.

- **The caller gives the nonce.** For the reason in [[0003-randomness-from-the-caller]], the library has no randomness, and a cipher without state cannot count. So the docs have to say what a repeated nonce does.
- **`write_message` answers true or false.** So no implementation can say why a decryption failed. `decrypt` makes the one error `DecryptionFailed` of it, and wipes the buffer, whatever the implementation left there.
- **A nonce of a wrong length is another error.** Its length is public and a bug of the caller, and no decryption starts with it.
- **The limit of a message is a method.** Else a message that is too long would reach a native function that fails, and the adapter would have to trap.

### Encapsulating and decapsulating

The trait in [[pkg/core/kem.blood]] is for a key encapsulation. The shared secret has a linear type, for the reason in [[0002-linear-secret-keys#The shared secret of a key encapsulation]].

- **A forged ciphertext is no error.** An implementation gives another secret for it, and the docs say what to do. An error of our own would undo what the algorithm protects.
- **`InvalidCiphertext` is only for what everybody can see,** without the secret key. Else the error would be the leak.
- **`kem_public_key` has the prefix,** because `public_key` belongs to `Signer`, and Blood has no overloading. A trait for both would break every signer for the sake of a name.
- **The core wipes the secret after a failure,** whatever the implementation left there, as `decrypt` does.

### Agreeing on a secret

The trait in [[pkg/core/key_agreement.blood]] is for an algorithm where both sides have a key pair, such as ECDH. It gives the same linear `SharedSecret` as a key encapsulation.

- **It is an interface of its own,** and not a `Kem` with the public key of the sender as the ciphertext. That would need a hash over both public keys, so it would be another algorithm with other results, such as DHKEM.
- **It needs no randomness.** The caller makes a `SecretKey` for each side, so one interface covers a key that stays and a key for one use.
- **`agreement_public_key` has the prefix** for the reason of `kem_public_key`.
- **`InvalidPublicKey` is the only error of an implementation.** Everybody can compute from the public key whether it comes, so it tells nothing about the secret key.

### Signing a digest

An algorithm that signs a digest is a type of its own, and it refuses a message of another length. With a flag instead, a caller could pass a digest where a message belongs, and nothing would refuse it.

A randomized signature is a separate function too, `sign_randomized`, and not a setting of `sign`. So `sign` keeps its promise of the same bytes, and a reader of the code sees which one it is. It works for every algorithm and gives the signature of `sign` where no implementation has a faster one, so generic code needs no question before it.

Extra randomness is a separate function. An algorithm without a place for it takes 0 bytes, so randomness that would have no effect is an error.

### The secret key

The only type for a secret key is in [[pkg/core/secret_key.blood]]. The reason for its form is in [[0002-linear-secret-keys]].

### A new secret key

`SecretKey.generate` in [[pkg/core/secret_key.blood]] makes a key for any algorithm. The caller hands it the source of randomness, for the reason in [[0003-randomness-from-the-caller]].

It gives the drawn bytes only to `from_mut`, which wipes them also when it refuses the key. So a draw that is no valid key leaves nothing behind.

It draws again only for `InvalidSecretKey`, at most 128 times. A source that gives only zeros would else never end in an algorithm that refuses zero. An algorithm that allows less than half of all values has to raise that number.

### The wipes

The functions in [[pkg/core/wipe.blood]] do every wipe of the library. `wipe` overwrites a secret that has a name, and `wipe_stack` the part of the stack that the function before it used.

The second one is there because the compiler keeps values on the stack that have no name in the code. The native code wipes its buffers and leaves such values too. It overwrites 64 KB. The deepest call that we measured used 41 KB, in our ML-KEM in a build with `--dev`. In AWS-LC it is 32 KB, in ML-KEM-1024.

Only the key generation of ML-DSA in AWS-LC needs more, 80 KB for ML-DSA-87, because it has its matrix on the stack. `wipe_deep_stack` runs after it and overwrites 128 KB. Every other call would pay for that size too, and a short HMAC spends most of its time in the wipe already.

**What went wrong with `std.mem.volatile_zero` alone.** With Blood 0.0.26 and older, LLVM 18, 19, and 20 drop the call of a function that only does such a write, on its own buffer or on a buffer on the stack of its caller. They take it for a function without an effect. Then the nonce of ECDSA stayed on the stack, which gives the key away. LLVM 21 and newer keep the call. The issues are [anomalyco/blood#7226](https://github.com/anomalyco/blood/issues/7226) and [anomalyco/blood#11011](https://github.com/anomalyco/blood/issues/11011).

**Blood fixed it in 0.0.27,** with [anomalyco/blood#11112](https://github.com/anomalyco/blood/pull/11112). The compiler now writes an empty assembly instruction after each such write, and LLVM may not drop that. So the Blood that this repo pins keeps the call with every LLVM. We saw it in builds with LLVM 18 to 22, for functions that are not inlined.

**`wipe` keeps a barrier of its own.** It calls `black_box` after the write, which gives an empty assembly instruction too. So a wipe does not depend on the fix in the compiler, also when a later Blood loses it.

All are public, because each package calls them, and another implementation needs them too. A test cannot see that a function calls them, so [[development#The search of the memory]] looks at a running program.

### The errors

The file [[pkg/core/error.blood]] has the one error type of the library, and the check that every fixed-size format needs.

An error of `std.crypto` or of another package never reaches a user, so each package turns it into `noble_blood.core.Error`. A new way to fail is a new case there.

A signature that is not valid is no error: `verify` answers false for it, for a wrong length, and for malformed bytes. So a caller cannot mistake a failure for a valid signature.

## AWS-LC

The package `noble_blood.awslc` runs the algorithms with AWS-LC v5.19.0. The file [[pkg/awslc/shim.c]] calls it, and [[pkg/awslc/awslc.blood]] is the layer over that.

- **The archive is the one of Blood,** from its package `crypto.awslc`, with a prefix on each name. So a program that uses both links one library. [[tools/awslc-archives.sh]] compares them.
- **Argon2 is a library of its own in that archive,** see [[0008-the-reference-code-of-argon2]].
- **The C code is typed by the headers of AWS-LC.** Blood could call AWS-LC without it, but then no compiler would check the arguments.
- **No state stays in C between two calls,** and nothing there but [[0009-rsa-only-in-aws-lc#Random bytes inside of AWS-LC|RSA]] and [[overview#AWS-LC#The randomized signer of ECDSA|the randomized signer]] draws random bytes.
- **AWS-LC wipes what it frees.** The C code wipes its own buffers, and `wipe_stack` runs after each call with a secret, as in the other packages. After the key generation of ML-DSA it is `wipe_deep_stack`.

The page [[docs/guide/implementations.md]] has the table of what runs on what, and the first test in [[pkg/awslc/awslc_tests.blood]] is the same table.

### Where the rules differ

AWS-LC takes some input that we refuse. Our rule wins, with a check in [[pkg/awslc/awslc.blood]]. The published vectors with invalid input found each of these cases, or hold it.

| Algorithm | AWS-LC | What we do |
| --- | --- | --- |
| Ed25519 | Takes a public key of small or mixed order, and one that is not canonical | A signature that AWS-LC accepts also has to pass `verify` of `std.crypto`, which is strict |
| ECDSA over secp256k1 | Takes a high `s` | A comparison refuses it before the call |
| ECDSA | Signs with a random nonce | `sign` stays ours, see [[0006-aws-lc-by-default#What stays ours, and why]], and [[overview#AWS-LC#The randomized signer of ECDSA]] takes it |
| ML-DSA | Signs with its own random bytes | Our signer stays, for the same reason |
| Points of SEC 1 | Takes forms with another first byte | The C code takes only `2` and `3` |

The second `verify` of Ed25519 costs its time again. A check of the key alone would be enough, but `std.crypto` has none that is public, and our own would be new code. AWS-LC refuses the rest itself: a zero of X25519, a point beside the curve, and a public key of ML-KEM with a number that is too large. For ML-DSA it refuses the same signatures as we do, also the ones with malformed hints.

### The randomized signer of ECDSA

The function `sign_randomized` of [[pkg/core/signer.blood]] promises no bytes, so over P-256 and P-384 it runs `ECDSA_do_sign` of AWS-LC. For a signature of `sign`, the multiplications of our own code and the check take almost all of the time.

- **AWS-LC draws the nonce.** It mixes a SHA-512 of the secret key and the digest into the draw, so a bad source of randomness alone does not repeat a nonce.
- **Nothing checks the signature.** The check of [[overview#The curves#The shared code of the curves#The ECDSA signer checks its signature|our signer]] is there because the nonce is the same for the same message. Here it is another one, so a correct and a wrong signature together do not give the key. A `verify` in the C code would make the call about 5 times as slow over P-256 and 4 times over P-384, and a caller who wants it can call `verify`.
- **What an error can still do.** A signature that was made with one wrong bit in the secret key tells which bit that was. So it takes an error for each bit, and not one for the whole key.
- **Pure Blood gives the signature of `sign`.** The package has no right to randomness, and the nonce of RFC 6979 needs none. An `Unsupported` would only make each caller write that branch.
- **secp256k1 and ML-DSA are not there.** AWS-LC could sign with both, and nobody needs it yet. secp256k1 would also need the low `s` after the signature.

### X-Wing from its parts

The file [[pkg/awslc/x_wing.blood]] puts ML-KEM-768, X25519, SHAKE256, and SHA3-256 of AWS-LC together. AWS-LC has no X-Wing, but it has every part.

The steps are the ones of [[overview#The post-quantum algorithms#X-Wing]], a second time, because that code cannot reach AWS-LC. The same vectors hold both.

### What the check for timing leaks allows

[[tools/ctgrind.sh]] runs AWS-LC too. The file `tools/ctgrind/awslc.supp` names every function in it where Valgrind reports something, with the reason why that is no secret. We read the source of each.

Most of them are places that AWS-LC itself marks as public, such as whether a key is in range and whether a point is the neutral one. The marks are not in the archive, because it is a normal build.

Two reports are about a memory address, in the addition of two points of secp256k1 and of P-384. The compiler uses a register again whose value is always zero there. We read the machine code to find that out.

For ML-DSA, the entries are about the draws of the public matrix and of the small secret numbers. AWS-LC marks both in its source, with the reason that we give in [[overview#The post-quantum algorithms#ML-DSA#What a signature may show about its loops]].

The function `public_status` in [[pkg/awslc/public_status.blood]] is our own mark, for whether X25519 gave zero.

For RSA, AWS-LC treats the sizes of the secret numbers as public, and each loop over a number depends on them. So [[tools/ctgrind/shim.c]] takes the place of the three functions that give a size, and marks only that as public. What is left are branches on whether a key is right, and none on a memory address. The entries hold only inside of our functions for RSA.

## The curves

The package `noble_blood.curves` has a folder for each curve, such as `pkg/curves/ed25519`, with its code, its tests, and its test vectors. All of them share the namespace `noble_blood.curves`, so a private name carries the name of its curve.

A name without one, such as `modular_mul` or `declassify`, is for code that fits any curve.

What two curves share is in the root of the package.

### The shared code of the curves

The curves secp256k1, P-256, and P-384 are our own code, and they share all of it but their numbers, their formulas for points, the hash, and the rule for `s`. So the check of a new signature exists one time.

One type for each curve implements the trait `Curve` in [[pkg/curves/curve.blood]]. The functions of ECDSA and ECDH take that type as a parameter, and the compiler makes a version for each curve.

The type also says whether ECDSA needs the low `s`, and which hash it uses. These are rules of the signature and not of the curve, but each curve here has only one answer, and a second trait would hold nothing else.

#### The ECDSA signer checks its signature

Neither RFC 6979 nor SEC 1 asks for this check. We do it because the nonce is the same for the same input, so one correct and one wrong signature of a message can give the secret key away.

A signature that fails becomes the error `SigningFailed`, and zeros replace it. The function `ecdsa_is_right` in [[pkg/curves/ecdsa.blood]] takes only the nonce and the signature from the signer, and makes the rest again:

- **The nonce.** A wrong bit before its first use gives a valid signature, and no verification finds that. With the correct signature of the same message it gives the key away. So the check makes the nonce again and compares the two.
- **The public key.** It comes from the bytes of the secret key, not from the number that signed. Else a wrong key would fit its own signature.
- **The digest.** A type that hashes the message does it two times, and hides the length from the compiler, which could else keep one digest for both. A type for a digest reads the one of the caller again.
- **The recovery number.** The check gets it from its own sum of points, also when the caller asked only for the signature. So there is one path to sign, and one check.

The verification itself is `ecdsa_matches`, the same as in `verify`. It does not branch, and it wipes `s` and what comes from it, because a wrong `s` is a secret.

- **It costs about 3.5 times the time.** Signing alone makes one multiplication of a point, and the check three more.
- **It does not find an input that was wrong from the start.** A secret key, a message, or a digest that changed before both reads gives a valid signature for that input. Its nonce is another one too, so it gives nothing away.
- **It does not cover two errors at once,** such as one in the signature and one in the result of the check.

#### The arithmetic

[[pkg/curves/modular.blood]] has the arithmetic modulo any prime of 256 or 384 bits, and [[pkg/curves/curve.blood]] the points of any curve. A curve supplies its numbers and formulas through the trait `Curve`.

- **A number carries its prime in the type.** So nobody adds a coordinate to a scalar. The type names the curve too, so nobody mixes the numbers of two curves.
- **Every number has room for 384 bits.** Blood has no parameter for the length of an array. The curve says how many limbs it uses, which is a constant for the compiler, so P-256 and secp256k1 do no work for the others. We measured no difference to the code that had only four limbs. A type of its own for each length would repeat the signer and its check.
- **A copy of a secret shows in the code.** The types that hold one are not `Copy`, and `blood-lint.json` tells the lint that this is on purpose.
- **Every result is fully reduced.** Each number has one form, so a comparison needs no step before it that somebody could forget. It costs a subtraction for each addition.
- **The addition is complete.** The formulas of Renes, Costello, and Batina hold for all pairs of points, so no special case needs a branch or a proof. They have a version for each kind of curve. secp256k1 has `a = 0`, and P-256 and P-384 have `a = -3` and share their formulas in [[pkg/curves/minus_three.blood]].
- **One multiplication serves every caller.** It takes any point, and it is constant in time also for `verify`, which has no secret. A faster one for public numbers would be a second function that must never see a secret.
- **No blinding.** Nothing depends on a secret in time or in a memory address, so there is nothing to blind. Power use and planted faults are not covered.

#### Where a secret meets a branch

The function `declassify` in [[pkg/curves/declassify.blood]] is the only way from a secret to a branch, and it has seven calls.

- **Whether a secret key is valid.** The caller gets this answer as an error.
- **Whether a candidate for the nonce is in range.** A refused one is never used. The chance is about 2^-128 over secp256k1, 2^-32 over P-256, and 2^-194 over P-384.
- **Whether `r` or `s` is zero.** Then the next candidate follows, and no signature with a zero leaves the function.
- **Whether a new ECDSA or Schnorr signature passed its check,** with one call for each. The caller gets this answer as an error, and a wrong signature stays inside.
- **Whether the common point of ECDH is neutral, and whether X25519 gave zero.** The caller gets this answer as an error, and the public key of the other side decides it.

#### The wipes of the curves

Each secret with a name has a wipe that runs on every path. The values without a name are on the stack, so [[overview#The core#The wipes|wipe_stack]] runs after each call that had a secret.

Without that one the wipes of the names are not enough: the search found the key and the nonce. [[development#The search of the memory]] looks for them and for what comes from them. It cannot make a signature fail, because that takes an error of the computer. So we searched after a planted one by hand, and found nothing.

### Ed25519

The adapter in [[pkg/curves/ed25519/ed25519.blood]] is the pure-Blood code, and runs the native `std.crypto`. It adds no check of its own, because the native one is already the strict one that we want.

The native code does not check a signature that it made, and neither do AWS-LC and we. A call of `verify` would miss a nonce that changed before its first use, and that signature gives the key away too. A complete check needs the nonce, which the native code keeps inside.

The page [[docs/guide/curves.md]] lists what it refuses. That list is a promise and not only a description: an implementation that replaces the native one has to refuse the same, and also accept the same.

These test vectors hold it to that, in [[pkg/curves/ed25519/ed25519_tests.blood]]:

- **RFC 8032 and Wycheproof** are complete. The 29 "acceptable" vectors of Wycheproof count as refused.
- **ed25519-speccheck** adds public keys that are not canonical, and more signatures that fit only the cofactored equation.
- **Four signatures** have an odd `R` under a normal public key, which no public collection has. The algorithm of the RFC in Python made them, not our code.

A non-canonical public key has no vector that shows its check alone. Every such encoding is a point of small or mixed order, so the check of the order refuses it too.

### secp256k1

ECDSA, Schnorr, and ECDH over secp256k1 are our own code in pure Blood, because `std.crypto` has no such curve. Correct and constant in time comes before fast.

The two types of ECDSA in [[pkg/curves/secp256k1/ecdsa.blood]] share every step, and only one hashes the message. Their choices are the ones of noble-secp256k1: the nonce of RFC 6979, a low `s`, and a refused high one. The page [[docs/guide/curves.md]] lists what `verify` refuses.

The extra randomness of ECDSA has exactly 32 bytes. The RFC allows any length, but an interface with a free length could not refuse a wrong one.

#### The low form of a foreign signature

`secp256k1_low_s` in [[pkg/curves/secp256k1/ecdsa.blood]] changes a high `s` of other software into the low one. It is a function before `verify`, and not a setting of it.

OpenSSL gives a high `s` for about half of its signatures, so a program that checks tokens with `ES256K` needs both forms. A flag on `verify`, or a second type that takes both, would put the loose rule one word away from the strict one, in code that does not say why. The call of a function shows where a program gives the strict rule up.

It refuses numbers out of range but does not verify, and everything in it is public.

#### Recovering the public key

A signature with its recovery number and the digest gives the public key. The functions for it are in [[pkg/curves/secp256k1/ecdsa.blood]] and not in an interface, because no other algorithm here can do it.

- **The number is a field of its own.** SEC 1 defines no format for it. In 65 bytes, noble-curves puts it first and Ethereum last. A caller who mixes up the two gets a wrong public key instead of a refusal, when the first byte of `r` is below 4. With two arguments that cannot happen.
- **The low `s` flips the parity.** Negating `s` stands for negating the nonce, and so for the other `y`. The signer flips it with a mask. The verification adds up to the point that fits the low `s`, so its parity needs no correction, and the two are computed in different ways.
- **It refuses a high `s`,** as `verify` does. So a key that it gives always verifies the signature. The `ecrecover` of Ethereum takes a high one, and the docs say how to change it.
- **It gives a point only for a public input.** So it branches, and it wipes nothing.
- **Nothing instead of an error.** Malformed input has no public key, just as it is no valid signature in `verify`.

A signer reaches the numbers 2 and 3 with a chance of about 2^-128, and nobody knows a nonce for them. So the tests choose `r` and compute the public key, and compare the number of the verification.

#### Schnorr signatures

The type in [[pkg/curves/secp256k1/schnorr.blood]] follows BIP 340 byte for byte. It shares the arithmetic, the check of a secret key, and the wipes with ECDSA.

A key and a nonce stand for the point with the even `y`. One function, `bip340_even_y`, makes the point and negates the scalar for both. It selects and never branches, because the parity before that is a secret of the signer.

BIP 340 leaves the length of the message free, and so do we. A type for a digest would add nothing, because a digest is only a message of 32 bytes.

##### The signer checks its signature

BIP 340 recommends that a signer verifies its signature before it gives it out, and allows to leave that out. We do it, and a signature that fails becomes the error `SigningFailed`.

Without extra randomness the nonce depends only on the key and the message. So who gets one correct and one wrong signature of the same message, after an error in the hash `e`, can compute the secret key. It takes one error of the computer, and the caller cannot see it.

BIP 340 asks only for the verification, and that is not enough. A bit of the nonce that changes before its first use gives a valid signature, and so does a message that changes after the nonce is made. Each of them gives the key away next to the correct signature.

So the function `bip340_is_right` takes only the nonce and the signature from the signer, and makes the rest again:

- **The public key.** It comes from the bytes of the secret key, not from the number that signed. Else a wrong key would fit its own signature.
- **The nonce.** The check hashes the key, the message, and the randomness again, and compares. It does not make the point of the nonce again, so it accepts the nonce and its negation. The verification refuses the wrong one of the two, because its point has the odd `y`.
- **The challenge.** It comes from the message and the public key of the check.

The verification itself is `bip340_matches`, the same as in `verify`. It does not branch, and it wipes `s` and the last point, because a wrong `s` is a secret.

- **It costs about 2.5 times the time.** Signing alone makes two multiplications of a point, and the check three more. Correct comes before fast here.
- **It also covers the nonce zero,** which BIP 340 refuses. The point is then neutral, and the check fails.
- **It does not find an input that was wrong from the start.** A secret key or a message that changed before both reads gives a valid signature for that input. Its nonce is another one too, so it gives nothing away.
- **It does not cover two errors at once,** such as one in the signature and one in the result of the check.

#### The test vectors of secp256k1

The tests hold the vectors of noble-secp256k1 for the nonces, the extra randomness, and the sums of points, two files of Wycheproof, and all vectors of BIP 340.

For the recovery they hold the cases of `ecrecover` in the execution specs of Ethereum, without the ones where `v` is not 27 or 28, because `v` belongs to the caller. The signed examples of EIP-155 and EIP-712 give a secret key with its number. Wycheproof has no numbers, so there a test asks whether one of the four gives the public key, exactly when the signature is valid.

No public vector shows alone that Schnorr refuses an `r` at or above the prime or an `s` at or above the order. A test picks the point of the owner to fit a chosen `e`, which only the inner function allows.

An implementation that replaces this one has to pass all 11 files `ecdsa_secp256k1_*` of Wycheproof first, which [[tools/vectors.sh]] runs. The files with DER count only where the signature is valid DER with numbers of at most 32 bytes, because we have no DER.

Random numbers almost never reach the last carries of a reduction. So `secp256k1_reductions` has numbers that are chosen for them.

### P-256

ECDSA and ECDH over P-256 are our own code in pure Blood too. Blood has the curve in its package `tls`, but that one asks for the right `.Fs`, and each user of ours would have to grant it.

The numbers and the formulas are in [[pkg/curves/p256/point.blood]]:

- **The prime of the coordinates** has the sum of FIPS 186-4 for its reduction. Five times the prime goes in front, so no step gets below zero.
- **The order** has the reduction of Barrett. The estimate is right or 1 too low for this order, so one subtraction at the end is enough. Another order can need two.

#### Both forms of a signature

`verify` takes a high `s` here, and `sign` leaves `s` as RFC 6979 gives it. JWT with `ES256`, WebAuthn, and TLS have no rule for `s`, so half of their signatures have a high one.

So one signature has two valid forms, and the docs warn about it. noble-curves 2.5.2 refuses the high one by default and takes both with `lowS: false`. [[tools/vectors/compare.mjs]] uses that option.

The low `s` for `sign` alone was rejected. It helps nobody who verifies, and our signatures would differ from the examples of RFC 6979 and of NIST.

#### The test vectors of P-256

The tests hold the signatures of RFC 6979, those of NIST with SHA-256, the file of Wycheproof with SHA-256 and `r || s`, and its key agreements with points of SEC 1. noble-curves made the sums of points and the signatures with extra randomness.

The nonce of RFC 6979 comes from HMAC with the hash that signs. Ours is always SHA-256, so the examples with another hash are only verified.

An implementation that replaces this one has to pass all that [[tools/vectors.sh]] runs for P-256 first.

### P-384

ECDSA over P-384 is our own code in pure Blood, in the folder `pkg/curves/p384`. Only its numbers and its reductions are new, in [[pkg/curves/p384/point.blood]]. All else is the shared code of the curves.

Both primes, the one of the coordinates and the order, are 2^384 minus a number of at most 190 bits. So one function, `limbs_fold`, reduces both, and the order of secp256k1 too. It multiplies what is above 2^384 with that number and adds it below, three times. Comments give the bound after each time.

- **SHA-384 is the only hash,** for the message and for the nonce of RFC 6979, as in `ES384`.
- **There is no type for a digest and no ECDH.** Nobody needs them yet. Each would be a few lines over the shared code, and its vectors.
- **A high `s` is accepted,** for the reason in [[overview#The curves#P-256#Both forms of a signature]].

#### The test vectors of P-384

The tests hold the signatures of RFC 6979 and of NIST with SHA-384, and the file of Wycheproof with SHA-384 and `r || s`. noble-curves made the sums of points and the signatures with extra randomness.

Random numbers almost never reach the last carry of a reduction, so `p384_reductions` has numbers that are built for it. An implementation that replaces this one has to pass all that [[tools/vectors.sh]] runs for P-384 first.

[[pkg/curves/tokens_tests.blood]] has one token with `ES384` and one with `ES256K` and a high `s`, which the library jose made with OpenSSL.

### Key agreement over the curves

ECDH over P-256 and secp256k1 is in [[pkg/curves/ecdh.blood]], one multiplication of a point after the checks. The shared secret is the coordinate `x` of the common point, as in SEC 1.

- **The public key is the compressed form,** as in `Signer`. The interface has one length for each algorithm, and two functions for each curve change the form. A compressed key cannot name a point beside the curve, so nobody can forget that check.
- **Only the neutral point is refused,** and not a shared secret of 32 zero bytes. P-256 has two points with `x = 0`, and Wycheproof has a valid vector with one of them. A valid key never gives the neutral point, because the order is prime. So the check finds only an error of the computer.
- **No second multiplication checks the first one.** A wrong shared secret does not fit the one of the other side, and nobody publishes it like a signature. An attacker who causes errors on purpose is not covered.

#### X25519

The adapter in [[pkg/curves/x25519/x25519.blood]] runs the native `std.crypto`. It refuses a result of zero, which RFC 7748 leaves to the caller. The public key alone decides that.

It calls `x25519` and not `x25519_shared`, because the second one branches on the result in native code.

Its scalar and its product have wipes, and without them the search of the memory found the key. Without `wipe_stack` alone the search found nothing, but it does not know the numbers inside of the native code. So that wipe stays.

A public key that is not canonical, or that is on the twist, is taken, as the RFC wants it. The tests hold every special public key of Wycheproof.

## The ciphers

The package `noble_blood.ciphers` has four ciphers in pure Blood. Three are adapters over the native `std.crypto`, and XChaCha20-Poly1305 adds the one step that is missing there.

### AES-GCM and ChaCha20-Poly1305

The adapters are in [[pkg/ciphers/aes_gcm.blood]] and [[pkg/ciphers/chacha20_poly1305.blood]]. A nonce has 12 bytes and a tag 16, the only lengths that the native code has.

The native AES-GCM checks the tag before it decrypts. The native ChaCha20-Poly1305 decrypts first, and wipes the buffer when the tag is wrong. A test looks at the buffer after a failure, so an implementation that replaces one of them cannot leave the message there.

Decryption with AES-GCM copies the message once, because its native function has no version that writes into a slice.

### XChaCha20-Poly1305

Only HChaCha20 is our own code. It is the block function of ChaCha20 without the last addition, and the words that it gives began as public ones. So it takes the native block and subtracts them, and has no rounds of its own.

When Blood ships XChaCha20-Poly1305, it replaces this one after it passes the same vectors.

### The wipes of the ciphers

The native code wipes its buffers, but the compiler leaves values without a name on the stack, such as round keys of AES. So [[overview#The core#The wipes|wipe_stack]] runs after each call.

[[development#The search of the memory]] looks for the keys, for what comes from them, and for the message, also after a failed decryption.

### The test vectors of the ciphers

The tests hold the Wycheproof files of all four, without AES-192, which we do not have. They also hold the vectors of RFC 8439 and of the draft of XChaCha20, with the one for HChaCha20 alone.

From `gcmtestvectors.zip` of NIST they hold a part, two vectors for each combination of lengths. An implementation that replaces the native one has to pass all 1,500 vectors with a key of 128 or 256 bits, a nonce of 96 bits, and a tag of 128 bits. The script [[tools/vectors.sh]] runs them.

## The post-quantum algorithms

The package `noble_blood.pq` has ML-KEM, X-Wing, ML-DSA, and SLH-DSA. The arithmetic of the first two is a copy of blood-pq, for the reasons in [[0004-a-copy-of-blood-pq]], and the code around it follows the same project. ML-DSA and SLH-DSA are our own code.

### ML-KEM

The adapter in [[pkg/pq/ml_kem.blood]] is the pure-Blood code. AWS-LC takes the same secret key. It keeps only `d` and `z` of FIPS 203 as the secret key, and derives the long decapsulation key in each call. That costs one key generation for each decapsulation.

So no key from outside can have parts that do not fit together, and the check of section 7.3 of FIPS 203 has nothing to find. A key that exists only in the long form cannot be used here.

### X-Wing

The code in [[pkg/pq/x_wing.blood]] follows draft 11. It refuses the public points of X25519 that give zero for every secret key. The draft has no such check, so its `Decapsulate` gives a secret there and ours an error. Go, noble-post-quantum, and blood-pq refuse them too.

It calls `x25519` and not `x25519_shared` of `std.crypto`, because the second one branches on the result in native code. Our own check takes the way of the next section.

### ML-DSA

The code in [[pkg/pq/ml_dsa.blood]] follows FIPS 204 with its three parameter sets. The reasons against a copy are in [[0007-our-own-code-for-ml-dsa]]. Only the pure version with an empty context is there, as for SLH-DSA.

The secret key is the seed of 32 bytes, as for ML-KEM, and each call expands it again. So no key from outside can have parts that do not fit together. A key that exists only in the long form of FIPS 204 cannot be used here.

With AWS-LC, the public key and the verification run there, and the signer stays ours, see [[0006-aws-lc-by-default#What stays ours, and why]].

#### The arithmetic of ML-DSA

The file [[pkg/pq/ml_dsa_field.blood]] has the numbers modulo q, the transforms, the sampling, and the packing. Every number is from 0 to q - 1 after each step, so nobody has to follow how far a number can grow.

- **No division.** The products use the reduction of Montgomery, and the high bits a multiplication with a rounded inverse. A comment beside each says why the result is exact.
- **No table to copy.** The compiler computes the powers of 1753, so the code holds only the first two of them, and a test vector fails when one is wrong.
- **One function to pack** and one to unpack, for every number of bits that the standard has.
- **No check for an overflow** where the numbers are secret, for the reason in [[overview#The post-quantum algorithms#The checks for an overflow]].

#### What a signature may show about its loops

Signing repeats until a signature tells nothing about the key, and FIPS 204 allows that the time shows how often. Three answers pass through `declassify` for it, and each is only yes or no.

- **Whether a signature is thrown away.** The four checks of the standard give this one answer together, so nobody learns which one failed. The next pass uses new numbers for the mask, so the pass that failed is never seen.
- **Whether a byte of the challenge is too large.** `SampleInBall` then draws another one. This says nothing about the bytes that stay. AWS-LC makes the whole challenge public there. We do not, because one that is thrown away is never published. So our code looks at all places for each of its numbers.
- **Whether a half byte is too large for a small secret number,** when the seed is expanded. This says nothing about the half bytes that stay.

Two more values are public by themselves. `rho` is the start of the public key and makes the matrix. The hints are a part of the signature, and the signer writes their places only after it accepted the signature.

Clang made a branch of two masks in `SampleInBall`, for the place and for the sign of each number. [[tools/ctgrind.sh]] found both, and `black_box` stops it. That costs 15 percent of the time of a signature.

#### The signer makes each signature twice

FIPS 204 names no check. We compute the whole signature two times from the seed and compare, as for SLH-DSA, because one wrong bit in memory can give the secret key away. When the two differ, `SigningFailed` is the error, and zeros replace both.

Without extra randomness, the mask is the same for the same message. A wrong signature with this mask and another challenge, next to the correct one, gives the secret vector `s1` with one subtraction and one division.

**A verification is not enough.** It does not see a wrong mask, and it does not check the low bits, so an error that skips this check can give a valid signature that tells something about the key.

We flipped one bit in the memory or a register of a running signer for ML-DSA-44, at a random time:

| Signer | Runs | Refused | Wrong signature given out | Of these, valid | Of these, the key follows from it |
| --- | ---: | ---: | ---: | ---: | ---: |
| One computation | 4,800 | 0 | 730 | 64 | 253 |
| Two, as it is now | 6,000 | 987 | 0 | 0 | 0 |

In the other runs the signature was right or the program ended. Four of the 253 were also valid, so a verification would have let them out.

What the second computation does and does not do:

- **It finds an error in any step of one of the two.** The second run expands the seed and hashes the message again, with its own copy of the parameter set.
- **It costs twice the time.**
- **It does not find a seed, a message, or extra randomness that was wrong from the start.** The signature then belongs to another key or message and has another mask, so it gives nothing away.
- **It does not cover the same error in both,** such as one that stays in a constant of the program, and it does not cover the bytes after the comparison.

### SLH-DSA

The code in [[pkg/pq/slh_dsa.blood]] follows FIPS 205 with all twelve parameter sets. A set is only one line of numbers, so all twelve share every function, and leaving some out would save nothing.

The type is `SlhDsa<P>`, where `P` names the set. So one implementation of `Signer` serves all of them. Twelve types like the ones of ML-KEM would repeat it twelve times, because Blood has no name for a type with its parameter filled in.

The trait `SlhSet` lists the sets. It is public, because Blood hides an `impl` from other packages when one of its bounds is private, and then nobody could use `SlhDsa`. It is `@sealed`, so no other package can add a set with its own numbers.

Only the pure version with an empty context is there. `Signer` has no place for a context, and an own function for it would be a second way to sign. The version that signs a digest needs a type for each hash.

The secret key has no `PK.root`. The reason is in [[0005-the-secret-key-of-slh-dsa]].

#### The hashes and the trees

The file [[pkg/pq/slh_dsa_trees.blood]] has one function for `PRF`, `F`, `H`, and `T` of the standard, because they differ in little more than their input.

Above 128 bits, `H` and `T` take SHA-512, and the other two SHA-256. SHA-2 comes from `noble_blood.hashes`, and SHAKE256 from `std.crypto`.

- **A tree is a list of all its leaves,** which is hashed level by level in place. That needs at most 512 KB, and the code has no stack of nodes that somebody could get wrong.
- **SHA-2 reads `PK.seed` once.** Every hash of a node starts with the same block, so `Sha256.fork` and `Sha512.fork` copy the state after it. That is why they are public. Without them SHA-256 would read two blocks each time and not one.
- **One function makes a one-time key and signs with it.** The tree needs the end of each hash chain anyway, so the value for the signature is only copied on the way.

#### The digest of the message becomes public

The signer calls `declassify_bytes` on the digest that picks the leaves, and on no other value.

That digest is `H_msg` over the first part of the signature, the public key, and the message, so everybody who gets the signature computes it too.

The leaves have to be public before the signer computes the trees, because they decide which nodes go into the signature.

The roots of the trees become public with the signature too, but they are not on this list. They decide how far each hash chain goes, and `slh_chains_sign` looks at all 16 steps and selects without a branch. That costs no hash more, because the chain has to reach its end anyway.

#### The signer makes each signature twice

FIPS 205 does not ask for a check. We compute the whole signature two times and compare, because one wrong bit in memory can let others forge signatures. When the two differ, `SigningFailed` is the error, and zeros replace both.

Each key pair in the trees may sign only one value. When a node of a tree is wrong, the next layer signs a wrong root with the same key pair as always. That signature and a correct one together show more of its hash chains, and an attacker builds an own tree below it.

**A verification is not enough.** A wrong node that is also in the authentication path gives a signature that is valid. We flipped one bit in each of 4,800 runs of a signer without the check. It gave out 655 wrong signatures, 397 of them used a key pair for another value, and 336 of these were valid.

- **It finds an error in any step of one of the two:** the root, the randomness, the digest, the secret values, the trees, and the comparison of the two copies. The second run starts from the bytes of the key and the message again, with its own copy of the parameter set.
- **It costs twice the time.** A cheaper check would have to know the root of each tree, and to compute them is almost all of the work.
- **It does not find a key, a message, or extra randomness that was wrong from the start.** The signature then belongs to another key or another message. It uses no key pair for a second value, so it gives nothing away.
- **It does not cover the same error in both,** such as a processor that is wrong each time. An error that stays in the program, such as in a constant of SHA-512, is the worst one: with 192 and 256 bits, the key pairs are then the right ones and sign wrong roots. A verification in the same program would not find it either.
- **It does not cover the bytes after the comparison.** You then get a signature that is not valid.

Extra randomness makes such an attack harder but does not stop it, so the check also runs with it.

### Where a value becomes public

Two functions branch on a value that comes from the secret key or the randomness, and `tools/ctgrind/declassify.supp` allows both. For all other code, both stay secret until the public key, the ciphertext, or the signature leaves the library.

- **`sample_ntt` in [[pkg/pq/taken.blood]]** draws the public matrix from `rho`, and throws numbers away that are too large. `rho` is the end of every public key. The function gets nothing but `rho` and two counters, so allowing all of it hides no other secret. The Valgrind of CI cannot name it where Clang inlines it, so a second entry allows it inside of `expand_matrix`, which gets only `rho` too.
- **`declassify` in [[pkg/pq/declassify.blood]]** has these callers: whether X25519 gave zero, which the public point of the other side decides alone, [[overview#The post-quantum algorithms#SLH-DSA#The digest of the message becomes public|the digest of SLH-DSA]], [[overview#The post-quantum algorithms#ML-DSA#What a signature may show about its loops|the loops of ML-DSA]], and whether the two signatures of ML-DSA or SLH-DSA are equal. The caller gets the last answer as an error.

Whether a ciphertext is forged is not on this list. It stays secret, because the caller does not learn it either.

### The checks for an overflow

Blood checks a sum, a difference, and a product with a branch to a trap. In blood-pq the numbers are secret, so the first build had such branches on noise and on coefficients. None is ever taken, because no number comes near the limit.

They still had to go: they hide a real leak from Valgrind, and Clang removes other ones in each build. In one program two functions kept them, in another one a third. So [[pkg/pq/take.ts]] marks every function that calculates with a secret.

### The wipes of the post-quantum algorithms

The copy wipes what has a name. The compiler leaves more on the stack, so [[overview#The core#The wipes|wipe_stack]] runs after each call.

The deepest call of ML-KEM used 41 KB, in a build with `--dev`, and 31 KB in a release. SLH-DSA and ML-DSA used less than 24 KB with `--dev`. The secret vectors of ML-DSA are on the heap, and each has a wipe.

**A function with a secret makes no error.** It gives false, and its caller makes the error after the wipe. The type of the error has room for two numbers, and `InvalidPublicKey` uses none of them. The compiler fills that room with what a register holds, and in one build that was half of the one-time key of X25519. It then went to the caller inside of the error.

Without the wipe of the stack, the message of an encapsulation was there, which gives the shared secret away. So were noise, `sigma`, and products of the secret vector.

[[development#The search of the memory]] looks for the values that FIPS 203 names, also for a forged ciphertext. The layers inside of the transforms were searched once by hand.

For ML-DSA it looks for the seeds, the transforms of the secret vectors, the mask, and what a signature that was thrown away would show. Without the wipes of the vectors, it finds the transforms of the secret vectors on the heap, and without the one of the stack the random bytes that they come from.

It found nothing in AWS-LC with `wipe_stack` alone. A measurement of the depth showed that this wipe does not reach the end of the ML-DSA-87 key generation, so `wipe_deep_stack` is there for that.

For SLH-DSA it looks for the secret leaves and the parts of the hash chains that the signature does not show. Without the wipes a secret leaf was on the stack. Either the wipes of the names or the one of the stack is enough today, and we keep both.

### The test vectors of the post-quantum algorithms

The tests hold the vectors of Wycheproof with forged ciphertexts, one encapsulation of NIST for each size, a hash of Go over 100 keys, and the three vectors of the draft of X-Wing.

An implementation that replaces this one has to pass everything that [[tools/vectors.sh]] runs for ML-KEM and X-Wing first, also the random input against noble-post-quantum. Two more checks passed once and are not in that script: the hash of Go over 10,000 keys, and Wycheproof's `x25519_test.json` as the second half of X-Wing.

For ML-DSA they hold the hashes of [CCTV](https://github.com/C2SP/CCTV/tree/main/ML-DSA/accumulated) over 100 keys and signatures of each set, and three vectors of Wycheproof at the limit of the numbers in a signature. These other checks passed once and are not in the script. An implementation that replaces this one has to pass them too:

- The hashes of CCTV over 10,000 keys and signatures of each set, with both implementations.
- The hash of CCTV over the rounding, the high and low bits, and the hints of all 8,380,417 numbers modulo q.
- All 360 signatures and all 180 verifications of NIST against the inner functions. The files have few for an empty context, and the signing file has no seeds.

For SLH-DSA they hold one signature of NIST for each fast set, as its SHA-256, and the public keys for the small ones. A test build signs too slowly with a small set, so only [[tools/vectors.sh]] does that.

The files of NIST have few vectors for an empty context. All their other ones, 1,091 signatures with a context, with a hashed message, or for the inner function, passed once against `slh_sign` and `slh_verify`. An implementation that replaces this one has to pass them too.

## RSA

The package `noble_blood.rsa` in [[pkg/rsa/rsa.blood]] signs and verifies with RSA through the service `Crypto`. Why it has no pure-Blood code is in [[0009-rsa-only-in-aws-lc]].

It does not use the trait `Signer`. The lengths of a key and of a signature depend on the key, and a trait gives one length for a type. So it has types of its own for the two keys, and the padding and the hash are arguments.

### The form of an RSA key

A key goes through the service as its numbers in the order of RFC 8017, each as long as `n`: two for a public key, and eight for a secret one. So the layer needs no format with lengths inside, and no length of a secret number shows.

Users never see this form. They give the numbers of a JWK, or PKCS#8, which AWS-LC reads.

### Who checks an RSA key

`PublicKey.from_numbers` checks the public part, in Blood, and it is the same for a secret key. `noble_blood_rsa_check_key` in [[pkg/awslc/shim.c]] checks the rest, one time for each key that is read.

| Check | Who |
| --- | --- |
| 2048 to 8192 bits, an odd `n`, and the exponent | Ours, in Blood |
| The mark of CVE-2017-15361 | Ours, in Blood |
| The product of the primes, `d`, and the three numbers after it | `RSA_check_key` of AWS-LC |
| Whether `p` and `q` are prime, with 64 rounds | `BN_primality_test` of AWS-LC |
| The sizes of the primes, and the distance between them | Ours, with the numbers of AWS-LC |

A failure of AWS-LC in `RSA_check_key`, such as without memory, refuses the key and does not trap, because it gives no other answer for the two.

A signature does not repeat these checks, because they take half as long as the signature itself. Code that calls the service with numbers that nobody checked gets an error or a wrong signature that AWS-LC holds back, and no error in memory.

### The signature is checked

AWS-LC signs with the two primes on their own and puts the halves together. One wrong half gives a prime away, so it verifies each signature with the public key before it gives it out, in `rsa_default_private_transform`.

We do not repeat that. Any failure to sign becomes `SigningFailed`. A test in [[pkg/awslc/rsa_tests.blood]] changes one bit of each number that a signature uses, after the key was read, and no signature comes out.

### The test vectors of RSA

The tests are in `pkg/awslc`, because only that package may have C code. They hold the tokens of RFC 7515 and RFC 7520, which other programs made, and keys with one fault in each prime.

The key of RFC 7515 comes with its eight numbers and a signature that is always the same. So one vector covers the reading, the signing, and the verification. The published files of NIST and Wycheproof run in [[tools/vectors.sh]].

## The hashes

The package `noble_blood.hashes` has the adapters in [[pkg/hashes/sha2.blood]] and [[pkg/hashes/sha3.blood]], which run the native `std.crypto`. HMAC and HKDF are our own code over the interface `Hash`, so they work with a hash of any package. All of it is the pure-Blood code.

An adapter checks the length of `out` itself. The native function takes a longer one too and fills only its start, but [[pkg/core/hash.blood]] promises a trap.

`Sha256.fork` and `Sha512.fork` copy a running state, and only [[overview#The post-quantum algorithms#SLH-DSA#The hashes and the trees|SLH-DSA]] needs them. They are functions of these two types and no part of `Hash`, because no code over any hash needs them.

BLAKE and SHAKE are not here. They have a key or a free output length, which `Hash` cannot say yet.

### HMAC and HKDF

Both are in [[pkg/hashes/hmac.blood]] and [[pkg/hashes/hkdf.blood]]. The native ones exist only for SHA-2, and they check nothing that ours does not.

- **`verify_hmac` takes only a whole code.** An argument for the length would let a caller accept one byte. The native functions refuse a cut code too.
- **`hkdf_expand` refuses a key that is shorter than the digest.** RFC 5869 demands that length, and the native function ignores it.
- **Salt comes before the input key,** as in the RFC and in `std.crypto`. The noble libraries have the other order.

### The password hashes

Argon2 is in [[pkg/hashes/argon2.blood]], scrypt in [[pkg/hashes/scrypt.blood]], and PBKDF2 in [[pkg/hashes/pbkdf2.blood]]. All are wrappers around AWS-LC, the C code of Argon2, or the native `std.crypto`.

They are in this package and not in one of their own. PBKDF2 and scrypt are built from HMAC, as HKDF is, and noble-hashes has them in the same place. A package of its own would keep no right apart, because none of them needs one.

- **They are free functions and no interface.** The settings of Argon2, scrypt, and PBKDF2 have nothing in common, so a trait could only hide them. No algorithm of ours takes any password hash.
- **Every check is in Blood, before the service.** So both implementations refuse the same with the same numbers, and nothing is allocated for a refused call. The error names the setting, because a caller reads the settings from a database and has to find the wrong one.
- **The limits are an argument with a default.** An argument that the caller has to give would be copied without a thought. No limit at all would let one row of a database take the memory of a server. The defaults for Argon2 are the ones that hyper-blood had before.
- **The output is at most 64 KiB.** The specifications allow gigabytes, and then the output alone could end the program.
- **The functions give raw bytes.** The text form with `$` belongs to the program that stores it, and hyper-blood has its own reader.
- **PBKDF2 works over any hash,** as HKDF. Only SHA-256 and SHA-512 have native code that keeps the state of the key. The others start again with the key in each iteration, because `Hash` has no copy of a state. That costs time in pure Blood only.

Argon2i and Argon2d cost nothing more, because each implementation has them. Argon2i is also what makes [[development#The check for timing leaks#Code that reads memory by the password|the check of Argon2id]] strict.

### The wipes

`write_pure_hmac` in [[pkg/hashes/hmac.blood]] holds every secret on the way in one buffer for the padded key, which it wipes. The inner digest goes into `out`, and the outer digest then overwrites it.

The hash leaves parts of its input and of its state on the stack, and with them parts of the key. So `pure_hmac`, `verify_hmac`, and `hkdf_expand` run [[overview#The core#The wipes|wipe_stack]] at the end. That takes most of the time of a short HMAC. A plain hash does not, because its input is no secret for the library.

The password hashes wipe the memory that they fill in the native code and in C. Afterwards [[overview#The core#The wipes|wipe_stack]] runs, and the `verify` functions wipe the right hash too.

### The test vectors of the hashes

The tests in `pkg/hashes` hold a part of the published files, because all of them have several megabytes.

For the hashes the part is the borders of a block. For HMAC and HKDF it has valid and invalid vectors of each file. It leaves out the ones of the largest output, which the tests compare with the native function.

An implementation that replaces the native one has to pass the complete files first: the byte vectors of the NIST CAVP, the Keccak team's `KeccakKAT-3.zip`, and the `hmac_*` and `hkdf_*` files of Wycheproof. The script [[tools/vectors.sh]] runs them.
