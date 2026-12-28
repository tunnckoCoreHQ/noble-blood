# Overview

One crypto API for Blood. Users write against our types, and underneath runs the native `std.crypto`, another package, or our own code. When Blood ships something native, we swap it in and users change nothing.

The rules that make this swap possible are in [[0001-one-api-over-any-implementation]].

Blood is pre-alpha, and nobody audited its cryptography or this library. So every page for users says that nobody should use it in production.

## The parts

The folder `site` builds the landing page and the docs from `docs`. The other parts are what the repo ships.

| Part | What it is |
| --- | --- |
| `pkg/core` | The package `noble.core`: the interfaces, the secret key, and the errors that the other packages share. |
| `pkg/curves` | The package `noble.curves`: signatures over elliptic curves, with Ed25519 as the only algorithm so far. |
| `docs` | The documents for users and their agents. |
| `site` | The site, which publishes `docs` under `/docs`. |

### The packages to come

Three more packages are planned: `pkg/hashes`, `pkg/ciphers`, and `pkg/pq` for post-quantum algorithms. `pkg/core` itself has no algorithm: the ones that prove its interfaces are in its tests.

Each comes in a pull request of its own. They are separate packages, because Blood checks a whole package, so a project approves the rights of code that it never calls.

### The names of the packages

Each package is named `noble.<folder>`, such as `noble.core` in `pkg/core`, and its namespace is the same.

Blood reserves the name `core`. A package called `core` passes `blood check` in this workspace, but `blood pkg lock` refuses it in every project outside. Blood also lets a fetched package use only its own name as namespace, so all packages have the prefix.

## The core

The package `noble.core` lets generic code work with any algorithm. A type names the algorithm, such as in `hmac<Sha256>(key, data)`.

### The interfaces

The traits in [[pkg/core/hash.blood]] and [[pkg/core/signer.blood]] say what an algorithm supplies. Free functions beside them, such as `hash`, `sign`, and `verify`, are what a caller uses.

They are two things because the free functions check the lengths, once for every algorithm. As default methods of the trait, an implementation could replace them and lose the check. So `verify` answers false for a wrong length before any implementation sees it.

An interface for another kind of algorithm comes with the first real algorithm that needs it, so that we do not guess its shape.

Blood shapes the traits in three ways:

- A trait has no associated types, so generic code cannot name the length of a digest or a signature. The traits write into a slice, and the free functions return a `Vec<u8>`. A package can also have a function for one algorithm that returns an array.
- A `requires` of a trait cannot call a method of the trait. So the length of an `out` is a rule in the comment, and a wrong one traps in the implementation.
- A trait cannot extend another one, so `SecretKey.from_mut` needs a `Signer`. The first other interface with a secret key has to split that part off.

### Signing a digest

An algorithm that signs a digest is a type of its own, and it refuses a message of another length. With a flag instead, a caller could pass a digest where a message belongs, and nothing would refuse it.

Extra randomness is a separate function. An algorithm without a place for it takes 0 bytes, so randomness that would have no effect is an error.

### The secret key

The only type for a secret key is in [[pkg/core/secret_key.blood]]. The reason for its form is in [[0002-linear-secret-keys]].

### A new secret key

`SecretKey.generate` in [[pkg/core/secret_key.blood]] makes a key for any algorithm. The caller hands it the source of randomness, for the reason in [[0003-randomness-from-the-caller]].

It gives the drawn bytes only to `from_mut`, which wipes them also when it refuses the key. So a draw that is no valid key leaves nothing behind.

It draws again only for `InvalidSecretKey`, at most 128 times. A source that gives only zeros would else never end in an algorithm that refuses zero. An algorithm that allows less than half of all values has to raise that number.

### The errors

The file [[pkg/core/error.blood]] has the one error type of the library, and the check that every fixed-size format needs.

An error of `std.crypto` or of another package never reaches a user, so each package turns it into `noble.core.Error`. A new way to fail is a new case there.

A signature that is not valid is no error: `verify` answers false for it, for a wrong length, and for malformed bytes. So a caller cannot mistake a failure for a valid signature.

## The curves

The package `noble.curves` has a folder for each curve, such as `pkg/curves/ed25519`, with its code, its tests, and its test vectors. All of them share the namespace `noble.curves`, so a private name carries the name of its curve.

What two curves share goes to the root of the package, once the second one needs it.

### Ed25519

The adapter in [[pkg/curves/ed25519/ed25519.blood]] runs the native `std.crypto`. It adds no check of its own, because the native one is already the strict one that we want.

The page [[docs/guide/curves.md]] lists what it refuses. That list is a promise and not only a description: an implementation that replaces the native one has to refuse the same, and also accept the same.

These test vectors hold it to that, in [[pkg/curves/ed25519/ed25519_tests.blood]]:

- **RFC 8032 and Wycheproof** are complete. The 29 "acceptable" vectors of Wycheproof count as refused.
- **ed25519-speccheck** adds public keys that are not canonical, and more signatures that fit only the cofactored equation.
- **Four signatures** have an odd `R` under a normal public key, which no public collection has. The algorithm of the RFC in Python made them, not our code.

A non-canonical public key has no vector that shows its check alone. Every such encoding is a point of small or mixed order, so the check of the order refuses it too.
