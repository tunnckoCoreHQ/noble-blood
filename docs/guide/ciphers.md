---
description: AES-GCM, ChaCha20-Poly1305, and XChaCha20-Poly1305, how to pick a nonce, and what decryption refuses
---

# Ciphers

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC.

The package `noble_blood.ciphers` encrypts messages and authenticates them. Each algorithm is a type for the functions `encrypt` and `decrypt` of [noble_blood.core](interfaces.md#ciphers).

| Type | Secret key | Nonce | Largest message | Specification |
| --- | --- | --- | --- | --- |
| `XChaCha20Poly1305` | 32 bytes | 24 bytes | 256 GiB less 64 bytes | [draft-irtf-cfrg-xchacha-03](https://datatracker.ietf.org/doc/html/draft-irtf-cfrg-xchacha-03) |
| `ChaCha20Poly1305` | 32 bytes | 12 bytes | 256 GiB less 64 bytes | [RFC 8439](https://www.rfc-editor.org/rfc/rfc8439) |
| `Aes256Gcm` | 32 bytes | 12 bytes | 64 GiB less 32 bytes | [NIST SP 800-38D](https://csrc.nist.gov/pubs/sp/800/38/d/final) |
| `Aes128Gcm` | 16 bytes | 12 bytes | 64 GiB less 32 bytes | [NIST SP 800-38D](https://csrc.nist.gov/pubs/sp/800/38/d/final) |

Use `XChaCha20Poly1305` when you are free to choose. Take another one when a protocol asks for it.

```rust
pub struct Letter {
    pub nonce: Vec<u8>,
    pub ciphertext: Vec<u8>,
}

pub fn encrypt_letter(
    key: noble_blood.core.SecretKey<
        noble_blood.ciphers.XChaCha20Poly1305
    >,
    recipient: [u8],
    message: [u8],
) -> Letter
    needs {
        noble_blood.core.Crypto,
        std.sys.Random,
    }
    fails {
        noble_blood.core.Error,
        std.os.Errno,
    }
{
    let nonce = std.sys.Random.bytes(24)?
    let ciphertext = noble_blood.core.encrypt(
        key,
        nonce.view_of(),
        recipient,
        message,
    )?

    Letter { nonce, ciphertext }
}

pub fn decrypt_letter(
    key: noble_blood.core.SecretKey<
        noble_blood.ciphers.XChaCha20Poly1305
    >,
    recipient: [u8],
    letter: Letter,
) -> Vec<u8>
    needs { noble_blood.core.Crypto }
    fails { noble_blood.core.Error }
{
    noble_blood.core.decrypt(
        key,
        letter.nonce.view_of(),
        recipient,
        letter.ciphertext.view_of(),
    )?
}
```

The ciphertext is as long as the message, and then the tag of 16 bytes follows. The nonce is not in it, so store or send the nonce beside it. The nonce is no secret.

The extra data, here `recipient`, is not encrypted and not in the ciphertext. But the ciphertext decrypts only with the same extra data. Pass an empty `[]` when you have none.

## The nonce

**Never use a nonce twice with one key.** The library cannot see it when you do, and the encryption breaks without an error:

- **Both messages leak.** Who sees the two ciphertexts learns how the two messages differ. Who knows one message can then read the other.
- **An attacker can forge.** Two ciphertexts give away the secret that makes the tags. With AES-GCM the attacker can then change every message of this key, and with the two ChaCha20 algorithms every message of this nonce.

How to pick a nonce depends on its length:

- **24 bytes, `XChaCha20Poly1305`:** take 24 new bytes from `std.sys.Random` for each message. After 2^80 messages, the chance that two nonces were the same is about 1 in 2^33.
- **12 bytes, the other three:** count. The first message gets 0, the next one 1, and the count must survive a restart. When two sides share a key, give each side its own part of the nonces, or its own key.

Random nonces of 12 bytes are too short for many messages. NIST allows at most 2^32 messages under one key then, because the chance of a repeat grows with each one.

## What decrypt refuses

The function `decrypt` gives the whole message or an error, and never a part of it. It fails with `DecryptionFailed` when the key, the nonce, the extra data, or any bit of the ciphertext is wrong. A ciphertext that is cut off or too long gives the same error. The error does not say what was wrong, because that would help an attacker.

Two errors say that the call is wrong, not the ciphertext:

- **`WrongLength`:** the nonce has another length than the algorithm needs. Both functions give it.
- **`MessageTooLong`:** only `encrypt` gives it, for a message above the largest one.

NIST also allows AES-GCM with a nonce of another length. This library refuses these. It has no AES-192, and no shorter tag.

A right tag does not prove which key made the ciphertext. Somebody who knows two keys can make one ciphertext that decrypts with both. This matters when users pick the keys, such as from passwords.

## Secrets in memory

The library wipes its copies of the key, the keys that it derives, and the stack that the cipher used. It also wipes a message that failed to decrypt. The message that you get is yours to wipe. Registers are not wiped, and a trap ends the program without a wipe.
