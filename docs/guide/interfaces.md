---
description: How to write code that works with any algorithm, and how to add one
---

# Interfaces

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC.

The package `noble_blood.core` has one interface for each kind of algorithm: hashes, signatures, ciphers, key agreement, and key encapsulation. You pick the algorithm as a type, so the same code works with any of them. The package [noble_blood.hashes](hashes.md) has hashes, [noble_blood.curves](curves.md) has signatures and key agreement, [noble_blood.ciphers](ciphers.md) has ciphers, [noble_blood.pq](post-quantum.md) has key encapsulation and signatures, and you can supply an algorithm of your own.

Each function that runs an algorithm needs `noble_blood.core.Crypto`, which says [what runs it](implementations.md). So your own functions say `needs { noble_blood.core.Crypto }` too, and `main` provides it. A new `SecretKey` and a wipe need nothing.

## Hash

The function `noble_blood.core.hash<H>(data)` gives the digest. For input in parts, use a `Hasher`:

```rust
pub fn hash_two<
    H: noble_blood.core.Hash + std.Storable,
>(
    first: [u8],
    second: [u8],
) -> Vec<u8>
    needs { noble_blood.core.Crypto }
{
    let hasher =
        noble_blood.core.Hasher.start<H>()
    hasher.update(first)
    hasher.update(second)
    hasher.finish()
}
```

With AWS-LC, a `Hasher` for SHA-3 or Keccak-256 keeps all of its input in memory until `finish`, because AWS-LC gives no state of these hashes away. SHA-2 keeps less than 300 bytes.

A function of your own that takes any hash needs both bounds, `H: noble_blood.core.Hash + std.Storable`, when it uses a `Hasher` or calls `hash`, `hmac`, `verify_hmac`, or a function of HKDF with `H`. The bound `std.Storable` says that the state owns its data. Without it, Blood refuses the function: `trait_impl` for a call, and `cannot_mutate_immutable_borrow` for a change of the state.

With two bounds, Blood wants the name of the trait in a call without a state, so write `noble_blood.core.Hash.digest_len<H>()` and not `H.digest_len()`. A call that names its algorithm, such as `hash<noble_blood.hashes.Sha256>(data)`, needs none of this.

An algorithm supplies these methods, in pure Blood:

| Method | What it does |
| --- | --- |
| `algorithm()` | The name for AWS-LC. Leave it out in yours, and the program runs your code. |
| `block_len()` | The bytes that the algorithm reads at a time |
| `digest_len()` | The length of the digest |
| `start_pure()` | A new state of the pure-Blood code |
| `update(mut state, data)` | Adds input |
| `finish_into(move state, mut out)` | Writes the digest and wipes the state. `out` must have `digest_len()` bytes, or the program traps. |

The type of an algorithm needs no code for `std.Storable`, because Blood decides it from the fields. A state of numbers, arrays, and `Vec` has it. A state with a slice, a view, or a function in a field does not, and no function of this library takes it.

Call `hash` and `Hasher`, not these methods. A trait of Blood cannot ask for `noble_blood.core.Crypto`, so the methods always run the pure-Blood code, also in a program with AWS-LC. For the same reason, an algorithm of yours that hashes calls `pure_hash<H>(data)` of `noble_blood.core` and `pure_hmac<H>(key, data)` of `noble_blood.hashes`.

## Secret keys

The type `SecretKey<S>` is a secret key of the algorithm `S`. It must end in `wipe()` on every path, or the code does not compile. Write `defer key.wipe()` where you take the key, and a call that fails wipes it too:

```rust
pub fn sign_once<
    S: noble_blood.core.Keyed
        + noble_blood.core.Signer,
>(
    mut secret: [u8],
    message: [u8],
) -> Vec<u8>
    needs { noble_blood.core.Crypto }
    fails { noble_blood.core.Error }
{
    let key: noble_blood.core.SecretKey<S> =
        noble_blood.core.SecretKey.from_mut(
            mut secret,
        )?
    defer key.wipe()

    noble_blood.core.sign(key, message)?
}
```

The call `from_mut` leaves zeros in the bytes that you gave it, also when it refuses the key. It fails with `WrongLength` or `InvalidSecretKey`.

The wipe has limits. A trap ends the program without it. A copy that you make of `key.expose_bytes()` stays in memory.

Your own implementation of an algorithm wipes with the functions of `noble_blood.core`. Do not write your own around `std.mem.volatile_zero`: with Blood 0.0.26 or older, LLVM 18, 19, and 20 drop the call of such a function, and the secret stays in memory. The functions of `noble_blood.core` do not depend on the fix in Blood 0.0.27:

| Function | What it does |
| --- | --- |
| `wipe(mut values)` | Overwrites the values of a slice with zeros |
| `wipe_stack()` | Overwrites the part of the stack that the function before it used. That function needs `@inline(never)`. It reaches 64 KB deep. |
| `wipe_deep_stack()` | The same for a function that uses more, up to 128 KB. |

Making a key needs the trait `Keyed`, and using it needs another one, such as `Signer`, `Aead`, `KeyAgreement`, or `Kem`. So code that does both asks for `S: noble_blood.core.Keyed + noble_blood.core.Signer`. With two traits, Blood wants the name of the trait in a call of a method, such as `noble_blood.core.Keyed.secret_key_len<S>()` and not `S.secret_key_len()`.

An algorithm supplies the methods of the trait `Keyed`:

| Method | What it does |
| --- | --- |
| `secret_key_len()` | The length of a secret key |
| `check_secret_key(bytes)` | Fails with `InvalidSecretKey` for a key that the algorithm does not allow |

### A new secret key

The call `SecretKey.generate` makes a key from random bytes. You hand it the source, so `noble_blood.core` itself has no access to randomness:

```rust
pub fn new_public_key<
    S: noble_blood.core.Keyed
        + noble_blood.core.Signer,
>() -> Vec<u8>
    needs {
        noble_blood.core.Crypto,
        std.sys.Random,
    }
    fails {
        noble_blood.core.Error,
        std.os.Errno,
    }
{
    let key: noble_blood.core.SecretKey<S> =
        noble_blood.core.SecretKey.generate({
            n => std.sys.Random.bytes(n)?
        })?
    defer key.wipe()

    noble_blood.core.public_key(key)
}
```

Use `std.sys.Random` as above in a program, because it asks the operating system. Any other source is for tests. Your own package needs `.Random` in its `caps`, when it sets them.

Some algorithms do not allow every value as a key. The call then draws again, and wipes the bytes that it leaves behind. It fails in these cases:

- The source fails. You get the error of the source.
- The source gives another number of bytes than it was asked for. The error is `WrongLength`.
- The source gives no valid key in 128 draws. The error is `InvalidSecretKey`, and the source is broken.

## Signatures

| Function | What it does |
| --- | --- |
| `public_key(key)` | The public key of a secret key |
| `sign(key, message)` | A signature, the same one each time |
| `sign_with_randomness(key, message, randomness)` | A signature with extra randomness of exactly `S.randomness_len()` bytes |
| `sign_randomized(key, message)` | A signature that can be another one each time. Over P-256 and P-384 it is [much faster with AWS-LC](curves.md#sign-many-tokens). Everywhere else it is the one of `sign`. |
| `verify<S>(public_key, message, signature)` | True only for a valid signature |

The function `verify` never fails. A wrong length and malformed bytes give false.

These functions can fail with `SigningFailed`. Then an algorithm that checks its own signatures made a wrong one, because the computer made an error. You get no signature.

An algorithm that signs a digest is a type of its own. It refuses a message that does not have the length of the digest.

An algorithm supplies the methods of the traits `Keyed` and `Signer`:

| Method | What it does |
| --- | --- |
| `algorithm()` | The name for AWS-LC. Leave it out in yours, and the program runs your code. |
| `public_key_len()`, `signature_len()` | The lengths of the formats |
| `randomness_len()` | The length of the extra randomness, or 0 when the algorithm takes none |
| `write_public_key(key, mut out)` | Writes the public key |
| `write_signature(key, message, randomness, mut out)` | Writes the signature. `randomness` is empty or has the full length. |
| `check_signature(public_key, message, signature)` | True only for a valid signature |

Call the functions and not these methods, because the functions check the lengths first, and only they run AWS-LC.

## Ciphers

| Function | What it does |
| --- | --- |
| `encrypt(key, nonce, extra_data, message)` | The encrypted message and then the tag |
| `decrypt(key, nonce, extra_data, ciphertext)` | The message, or `DecryptionFailed` |

Never use a nonce twice with one key. The page [Ciphers](ciphers.md#the-nonce) says what happens then, and how to pick one.

```rust
pub fn read_and_forget<
    C: noble_blood.core.Aead,
>(
    move key: noble_blood.core.SecretKey<C>,
    nonce: [u8],
    ciphertext: [u8],
) -> Vec<u8>
    needs { noble_blood.core.Crypto }
    fails { noble_blood.core.Error }
{
    defer key.wipe()

    noble_blood.core.decrypt(
        key,
        nonce,
        [],
        ciphertext,
    )?
}
```

An algorithm supplies the methods of the traits `Keyed` and `Aead`:

| Method | What it does |
| --- | --- |
| `algorithm()` | The name for AWS-LC. Leave it out in yours, and the program runs your code. |
| `nonce_len()`, `tag_len()` | The lengths of the formats |
| `max_message_len()` | The most bytes of one message |
| `write_ciphertext(key, nonce, extra_data, message, mut out)` | Writes the encrypted message and then the tag |
| `write_message(key, nonce, extra_data, ciphertext, mut out)` | Writes the message and gives true. For a wrong tag it gives false, and leaves nothing of the message in `out`. |

Call the functions and not these methods, because the functions check the lengths first, and only they run AWS-LC.

## Key agreement

Two sides agree on a secret. Each has a key pair, and sends its public key to the other one.

| Function | What it does |
| --- | --- |
| `agreement_public_key(key)` | The public key of a secret key |
| `agree(key, public_key)` | The shared secret of your secret key and the public key of the other side |

Both sides get the same `SharedSecret`. **It is not a key.** Its bits are not evenly random, so derive a key from it with [hkdf](hashes.md#hkdf):

```rust
pub fn session_key<
    A: noble_blood.core.KeyAgreement,
>(
    key: noble_blood.core.SecretKey<A>,
    their_public_key: [u8],
    info: [u8],
) -> Vec<u8>
    needs { noble_blood.core.Crypto }
    fails { noble_blood.core.Error }
{
    let secret = noble_blood.core.agree(
        key,
        their_public_key,
    )?
    defer secret.wipe()

    noble_blood.hashes.hkdf<
        noble_blood.hashes.Sha256
    >([], secret.expose_bytes(), info, 32)?
}
```

The page [Curves](curves.md#key-agreement) says what belongs into `info`, and which public keys are refused. The type `SharedSecret` must end in `wipe()` on every path, as in the next section.

An algorithm supplies the methods of the traits `Keyed` and `KeyAgreement`:

| Method | What it does |
| --- | --- |
| `algorithm()` | The name for AWS-LC. Leave it out in yours, and the program runs your code. |
| `public_key_len()`, `shared_secret_len()` | The lengths of the formats |
| `write_public_key(key, mut out)` | Writes the public key |
| `write_shared_secret(key, public_key, mut out)` | Writes the shared secret, or fails with `InvalidPublicKey` |

Call the functions and not these methods, because the functions check the lengths first, and only they run AWS-LC.

## Key encapsulation

Two sides agree on a secret: one publishes a public key, and the other one sends a ciphertext back.

| Function | What it does |
| --- | --- |
| `kem_public_key(key)` | The public key of a secret key |
| `encapsulate<K>(public_key, random)` | A ciphertext for the owner of the public key, and the shared secret |
| `decapsulate(key, ciphertext)` | The shared secret of a ciphertext |

A forged ciphertext gives a wrong secret and no error. The page [Post-quantum](post-quantum.md#a-forged-ciphertext-gives-no-error) says what to do about it.

The function `encapsulate` takes the source of random bytes like `SecretKey.generate`. It wipes them, because who knows them knows the secret.

```rust
pub fn new_session<K: noble_blood.core.Kem>(
    public_key: [u8],
    info: [u8],
) -> (Vec<u8>, Vec<u8>)
    needs {
        noble_blood.core.Crypto,
        std.sys.Random,
    }
    fails {
        noble_blood.core.Error,
        std.os.Errno,
    }
{
    let (ciphertext, secret) =
        noble_blood.core.encapsulate<K>(
            public_key,
            { n => std.sys.Random.bytes(n)? },
        )?
    defer secret.wipe()

    let session_key = noble_blood.hashes.hkdf<
        noble_blood.hashes.Sha256
    >([], secret.expose_bytes(), info, 32)?

    (ciphertext, session_key)
}
```

The type `SharedSecret` must end in `wipe()` on every path, or the code does not compile. A copy of its bytes and a key that you derive are yours to wipe, here the second result.

An algorithm supplies the methods of the traits `Keyed` and `Kem`:

| Method | What it does |
| --- | --- |
| `algorithm()` | The name for AWS-LC. Leave it out in yours, and the program runs your code. |
| `public_key_len()`, `ciphertext_len()`, `shared_secret_len()` | The lengths of the formats |
| `randomness_len()` | The random bytes of one encapsulation |
| `write_public_key(key, mut out)` | Writes the public key |
| `write_encapsulation(public_key, randomness, mut ciphertext, mut shared_secret)` | Writes both, or fails with `InvalidPublicKey` |
| `write_shared_secret(key, ciphertext, mut out)` | Writes the shared secret. For a forged ciphertext it writes a wrong one and does not fail. It fails with `InvalidCiphertext` only for a ciphertext that everybody can see is wrong. |

Call the functions and not these methods, because the functions check the lengths first, and only they run AWS-LC.
