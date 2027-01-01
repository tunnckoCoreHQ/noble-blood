---
description: How to hash and check passwords with Argon2id, scrypt, and PBKDF2, with good settings and limits
search:
  keywords: [password, argon2, argon2id, scrypt, pbkdf2, salt, pepper, login, KDF, OWASP]
---

# Passwords

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC.

A password hash is slow on purpose, so that somebody with your database can guess only slowly. The package `noble_blood.hashes` has three algorithms for it. Take Argon2id when you can choose.

| Function | What it gives | Specification |
| --- | --- | --- |
| `argon2id(password, salt, settings, len)` | `len` bytes, the first choice for new passwords | [RFC 9106](https://www.rfc-editor.org/rfc/rfc9106), version 0x13 |
| `scrypt(password, salt, settings, len)` | `len` bytes, for data that already uses scrypt | [RFC 7914](https://www.rfc-editor.org/rfc/rfc7914) |
| `pbkdf2<H>(password, salt, iterations, len)` | `len` bytes, for an old system or a rule that asks for it | [RFC 8018](https://www.rfc-editor.org/rfc/rfc8018), over HMAC |
| `verify_argon2id`, `verify_scrypt`, `verify_pbkdf2<H>` | True only for the right password. They take the stored hash in place of `len` | |

The functions `argon2i` and `argon2d` are there too, for data that uses them. Never take `argon2d` on a server.

## Hash and check

```rust
pub struct StoredPassword {
    salt: Vec<u8>,
    hash: Vec<u8>,
}

pub fn store(password: str) -> StoredPassword
    needs {
        noble_blood.core.Crypto,
        std.sys.Random,
    }
    fails {
        noble_blood.core.Error,
        std.os.Errno,
    }
{
    let salt = std.sys.Random.bytes(16)?
    let hash = noble_blood.hashes.argon2id(
        password,
        salt.view_of(),
        noble_blood.core.Argon2Settings {},
        32,
    )?

    StoredPassword { salt, hash }
}

pub fn is_right(
    password: str,
    stored: StoredPassword,
) -> bool
    needs { noble_blood.core.Crypto }
    fails { noble_blood.core.Error }
{
    noble_blood.hashes.verify_argon2id(
        password,
        stored.salt.view_of(),
        noble_blood.core.Argon2Settings {},
        stored.hash.view_of(),
    )?
}
```

- **Each password needs a new random salt** of 16 bytes. It is no secret, so store it beside the hash.
- **Store the settings too.** You need the same ones for the check, and you will want to raise them later.
- **Check with a `verify` function** and never with `==`. The functions compare in constant time. A stored hash of less than 16 bytes is an error, because a wrong password could match a short one by chance.
- **Give the same answer in the same time for a user who does not exist.** Hash the password with any salt and throw the result away, else the time tells an attacker which names exist.
- **These calls take long.** Run them on a worker, and limit how many run at the same time, because each one takes its own memory.

The result is raw bytes. The library does not write the text form `$argon2id$v=19$m=19456,t=2,p=1$salt$hash`, but its parts are the arguments of `verify_argon2id`, so a hash of another library fits.

## Settings

The defaults are the least that the [Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) of OWASP names. Raise them until a login takes as long as you can accept.

| Algorithm | Default | In the code |
| --- | --- | --- |
| Argon2id | 19 MiB, 2 passes, 1 lane | `Argon2Settings { memory_kib: 19_456, passes: 2, lanes: 1 }` |
| scrypt | `N` = 2^17, `r` = 8, `p` = 1, which needs 128 MiB | `ScryptSettings { cost_log2: 17, block_size: 8, lanes: 1 }` |
| PBKDF2 over SHA-256 | No default. OWASP names 600,000 iterations | `pbkdf2<noble_blood.hashes.Sha256>(password, salt, 600_000, 32)` |
| PBKDF2 over SHA-512 | No default. OWASP names 220,000 iterations | `pbkdf2<noble_blood.hashes.Sha512>(password, salt, 220_000, 32)` |

For Argon2id, RFC 9106 recommends more: 2 GiB with 1 pass and 4 lanes, or 64 MiB with 3 passes and 4 lanes when there is less memory. More lanes make nothing faster here, because they run one after the other.

A `secret` for Argon2 is the same for all passwords and is not in the database. It is the argument after the limits: `argon2id(password, salt, settings, 32, noble_blood.hashes.ARGON2_LIMITS, secret)`.

## Limits

The settings of a stored hash come from your database. One wrong row could ask for 4 TiB of memory, so each call has limits:

| Algorithm | The most, when you say nothing |
| --- | --- |
| Argon2 | `ARGON2_LIMITS`: 256 MiB, 16 passes, and 16 lanes |
| scrypt | `SCRYPT_LIMITS`: 256 MiB, and 16 lanes |
| PBKDF2 | `PBKDF2_MAX_ITERATIONS`: 10,000,000 iterations |

A call with more fails with `SettingOutOfRange` before it takes any memory. The error names the setting, the least, the most, and what it got. The last argument changes the limits, in both directions:

```rust
let most = noble_blood.core.Argon2Settings {
    memory_kib: 65_536,
    passes: 4,
    lanes: 4,
}

noble_blood.hashes.verify_argon2id(
    password,
    salt,
    settings,
    hash,
    most,
)?
```

A call at the limits takes seconds. On a server, set them to what your own hashes use.

The same error comes for what the specification does not allow, such as 0 passes, less than 8 KiB for each lane, or a salt of less than 8 bytes for Argon2. The output has at most 65,536 bytes, and scrypt goes up to `N` = 2^22.

**When the computer has no memory left,** the call fails with `NotEnoughMemory` with [AWS-LC](implementations.md). In pure Blood the program ends, because Blood has no way to ask for memory that may be refused. Linux often promises more memory than it has, and then it ends a program later. So neither is a reason for high limits.

## What the time and the memory tell

- **Argon2id and scrypt read memory in an order that depends on the password.** That is their design. Another program on the same computer can learn about this order from the cache of the processor. Argon2id does so only after the first half of its first pass, and scrypt in all of its second half. Argon2i and PBKDF2 never do.
- **The time of a check** does not depend on the stored hash. It does depend on the settings, and a little on the length of the password.
- **The functions wipe** all of the memory that they fill, the values between the steps, and the stack that they used. The password that you give and the bytes that you get are yours to wipe. A trap ends the program without a wipe.
