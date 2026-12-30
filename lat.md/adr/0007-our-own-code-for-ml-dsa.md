# Our own code for ML-DSA

The pure-Blood code of ML-DSA is our own, written from FIPS 204, and no copy of the draft for Blood. That draft has one of the three parameter sets, and most of it would have to change.

[The draft](https://github.com/anomalyco/blood/pull/2605) adds ML-DSA-65 to `std.crypto`. An outsider read it against the final standard and found no error. So a copy with a script, as in [[0004-a-copy-of-blood-pq]], was the first choice.

## Why it is no copy

We went through its functions one by one. What a script could take as it is, is the arithmetic modulo q, which is the small part.

- **The numbers of ML-DSA-65 are in its functions.** The lengths, the vectors, the packing, the small secret numbers, the high bits, and the hints are written for one set. The other two sets need each of them again, or changed by hand. Then the review of the outsider does not cover them.
- **It keeps the long secret key.** Ours is the seed, so half of its packing would be unused.
- **It branches on secrets.** The signatures that it throws away, their challenges, and the checks for an overflow have to change for [[tools/ctgrind.sh]]. It leaves the challenge of such a signature in memory.
- **It is a draft.** Its commit can disappear, and nobody fixes a copy of it.

Our code has one function for each step and takes the parameter set as an argument. It packs with one function for every number of bits.

## What replaces the review

Its check of the constants and of the rounding is worth much, so we made the same check of our code, over every number modulo q. The page [[overview#The post-quantum algorithms#The test vectors of the post-quantum algorithms]] has it.

## When Blood has ML-DSA itself

The native code replaces ours for each set that it has, with the same type for the user, under these conditions. They are the ones of [[0004-a-copy-of-blood-pq#When Blood has ML-KEM itself]] for a signature:

- It makes the key from the seed, and signs with random bytes that the caller gives, and without any. Else our API or our bytes would change.
- It makes each signature twice, or we do that around it.
- It passes the complete files of [[tools/vectors.sh]], and [[tools/ctgrind.sh]] and [[tools/memory.sh]] pass.
