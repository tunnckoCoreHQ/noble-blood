# Randomness from the caller

A function that needs random bytes takes the source as an argument, such as `SecretKey.generate<S>({ n => std.sys.Random.bytes(n)? })`. So every package keeps `caps: []`, and a project that only verifies grants nothing.

The other way is `needs { std.sys.Random }` on the function, which is shorter for the caller. We tried it on Blood 0.0.25 with a project outside of the repo.

Blood checks every function of a fetched package, also one that nobody calls. So `blood check` refused a project that only called `verify`, until it granted `.Random` to `noble_blood.core`. A right that everybody has to grant says nothing.

A package of its own for the keys would keep the right apart too. It was rejected, because the redraw and the wipe belong to `SecretKey`, and each user would add one more package for one function.

An encapsulation takes the source in the same way, and not the bytes. They are as secret as the shared secret, so the library draws them, wipes them, and checks their number. The extra randomness of a signature stays an argument of bytes, because nobody has to keep it secret afterwards.

Two things are the exception, because AWS-LC draws them and has no function that takes them from the caller: the salt of an RSA signature, see [[0009-rsa-only-in-aws-lc#Random bytes inside of AWS-LC]], and the nonce of a randomized ECDSA signature, see [[overview#AWS-LC#The randomized signer of ECDSA]].

## What follows

The caller gets more to decide, and the checks of this repo cannot prove that a package needs no right.

- The caller has the right and the choice of the source. A bad source gives bad keys, so the docs show `std.sys.Random` only.
- The error of the source goes to the caller as it is. It is the error of the caller's own code, so it breaks no rule of [[0001-one-api-over-any-implementation]].
- `blood check` in this workspace does not find a missing right. After a change of `needs` or `caps`, check a project outside that fetches the packages from Git with `caps: []`. A local clone works with a `file://` address and `BLOOD_PKG_ALLOW_LOCAL=1`.
