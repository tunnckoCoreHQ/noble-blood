# The reference code of Argon2

With `noble_blood.awslc`, Argon2 runs in the reference C code of its authors. AWS-LC has no Argon2, but the archive that we link has both.

The rule of [[0006-aws-lc-by-default]] is only about what AWS-LC has, so the other choice was the native `std.crypto` for both implementations.

## Why we link it

The reason is the one of AWS-LC itself: trust. Many programs run this code, and nobody audited the crypto of Blood.

- **It can say that there is no memory.** Argon2 needs more of it than all else here. The C code then gives an error, and the caller gets `NotEnoughMemory`. Blood has no allocation that can fail, so the native code ends the program.
- **It costs no new download and no new source.** It is in the archive that Blood builds for its own package `crypto.awslc`, and that package links it too. So a program with both has one copy.
- **Speed is no reason.** With the defaults, both take about 20 ms. Which one was faster changed from one measurement to the next. Both use the vector instructions of the processor.

It adds a license to a program with `noble_blood.awslc`, and `THIRD-PARTY-NOTICES.md` names it.

## What follows

Four things follow for the code and for the user.

- **The name `AWS-LC` stays** for the implementation, and the page [[docs/guide/implementations.md]] says which rows are the reference code.
- **A missing allocation is the one failure that does not trap.** That holds for Argon2 and for scrypt. The caller can still serve other requests, and nothing goes on with other code.
- **All lanes run in the thread of the caller.** The C code could start threads. The bytes are the same, and a library that starts threads surprises its caller.
- **A move to another archive** checks it with the rest, see [[development#The version of Blood#The version of AWS-LC]].
