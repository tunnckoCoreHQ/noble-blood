# Linear secret keys

A secret key is `noble_blood.core.SecretKey<S>`, a linear type over the algorithm `S`. The compiler refuses code that drops it, so a forgotten wipe does not compile, also in generic code.

Rejected were a plain type with a method to wipe it, and a function that lends the key to a closure. The first forgets silently. The second always wipes, but a key could then not live in a struct, and a closure in Blood cannot be stored.

## What the compiler refuses

We tried it on Blood 0.0.25 before we chose it, with a generic function that takes a key, signs, and fails halfway. A test of the repo cannot hold code that must not compile, so this list is the record.

- A path that does not end in `wipe`, also the path of a `?` before it.
- A key inside an `Option`, a `Vec`, a struct, or a `Result` that nobody takes apart.
- A key that goes to a generic function that drops its argument.
- A copy, and any use after the wipe.
- A key of one algorithm in a call of another one, because the type names the algorithm.
- A key that another package builds or takes apart, so nobody skips the checks of `from_mut`.

`defer key.wipe()` at the place that takes the key covers every path, and it runs after a failure too.

## The bytes are one type for every algorithm

Blood has no associated types, so a trait cannot name a key type of its own. `SecretKey<S>` holds a `Vec<u8>` of any length, and `S` only marks it.

An implementation reads the bytes with `expose_bytes` and derives what it needs in each call. So it cannot keep an expanded key between calls, which costs time in some algorithms.

The storage is `std.crypto.Secret`, in a private field, so rule one of [[0001-one-api-over-any-implementation]] holds.

## The shared secret of a key encapsulation

A `SharedSecret` in [[pkg/core/shared_secret.blood]] is linear too, for the same reason. It has no type of its algorithm, because no function takes it back, so there is nothing to mix up.

The alternatives were an array, which forgets silently, and a `SecretKey` of a cipher as the result. The second one would tie the interface to a cipher, and a shared secret often gives more than one key. A key agreement gives the same type.

- **`encapsulate` gives a pair.** Blood lets only the package that declares a linear struct take it apart, so a struct with two named fields would need a function for that. The two halves have different types, and a caller cannot swap them.
- **We tried the same misuse as above:** the secret dropped, taken as `_`, left in the pair, lost by a `?` before the wipe, used after the wipe, and wiped two times through a copy. Blood 0.0.25 refuses each.

## What it does not cover

These limits belong to Blood or to the caller, and no type of ours removes them.

- A trap ends the program and skips every `defer`, so the key stays in memory until the process ends.
- A caller can copy the bytes that `expose_bytes` lends, and nothing wipes that copy.
- The memory is not locked, so the system can write it to swap or to a core dump.
- A register can keep parts of a key, because the code generator decides that. The library overwrites the stack that it used, but no register.
