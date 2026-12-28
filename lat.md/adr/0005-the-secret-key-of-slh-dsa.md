# The secret key of SLH-DSA

The secret key of `SlhDsa` is `SK.seed`, `SK.prf`, and `PK.seed` of FIPS 205, in this order. The secret key of the standard also has `PK.root` at its end, and we leave it out.

## Why the root is not a part of it

The root comes from the other three parts, and random bytes in its place are no valid key. Four things follow from that:

- **`SecretKey.generate` fills a key with random bytes.** With the root in it, it would never draw a valid key. An own function for this one algorithm would break the interface.
- **A key from outside cannot have parts that do not fit together.** With the root in it, `check_secret_key` would have to compute the root to find a wrong one.
- **ML-KEM and X-Wing do the same,** so every secret key of `noble_blood.pq` is what its owner drew at random.
- **Nothing is lost.** The key is the first three quarters of the one in the standard, so everybody can convert both ways. The seed of noble-post-quantum is the same bytes.

## What it costs

Signing needs the root for the digest of the message, so each signature computes it again. That is one tree more than the 7 to 22 trees of its layers.

It is 7 to 12 percent of the time in the small sets, and 3 to 5 percent in the fast ones. The root could go into the tree of the highest layer, which signing computes anyway, but then that tree has to come first and stay in memory. We chose the simpler code.
