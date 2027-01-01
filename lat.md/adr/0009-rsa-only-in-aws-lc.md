# RSA only in AWS-LC

RSA signatures run with AWS-LC only, and pure Blood has no RSA. This is the one exception to the rule that an algorithm of AWS-LC also runs in pure Blood, from [[0001-one-api-over-any-implementation]] and [[0006-aws-lc-by-default]].

Programs need RSA to check tokens of others, such as the ones of a sign-in with Google or Microsoft. The user of this project decided it.

## Why there is no pure-Blood code

Constant-time RSA is a lot of risky code, and AWS-LC has it. The arithmetic works on numbers of up to 8192 bits, and Blood has none for a secret of that size that we could call.

- **The secrets are in the steps.** The size of a number, a reduction, and a place in a table of powers each give parts of a prime away. Attacks on all three are published.
- **One wrong signature gives the key away,** when it is made from the two primes. So the code also needs a check against errors of the computer.
- **Nobody reviewed such code here,** and the test vectors show none of these mistakes.

So we write no padding, no modular exponentiation, and no test of a prime. Our code only compares sizes, and looks for the mark of CVE-2017-15361 in the public `n`.

## How a program notices

Each call that needs RSA fails with `Error.Unsupported` when the program picked `PureBlood`, and `supports` in [[pkg/core/crypto.blood]] answers the question before. A trap or a false would hide the reason.

A call that does not compile would be better, and we looked at two ways to it:

- **A service of its own for RSA,** which only `AwsLc` provides. Then a library that reads tokens with several algorithms needs that service in all of its functions, also in a program that has no RSA key and picks `PureBlood`. Such a library asks at run time anyway, because the token names the algorithm.
- **A package of its own for the layer.** It has the same problem, and one more line in each `main`.

So the error wins over the compiler here, for the first program that needs this, hyper-blood. `verify` also fails with it and does not give false, because a program could take that for a wrong signature.

## Why not the RSA of Blood

[The package crypto.awslc of Blood](https://github.com/anomalyco/blood/pull/13352) has RSA since 0.0.29, and the Blood that we pin has it. We call the same archive ourselves, because that package does not do what the users of this one need:

- **It reads only PKCS#8.** A JWK has the eight numbers, so each user would write DER with a secret key in it.
- **It does not test the primes,** and has no function for it.
- **It checks the whole key for each signature,** which makes it 1.5 times as slow.
- **It needs `.Random` and a second `allow_ffi`** in every program with `noble_blood.awslc`, also in one without RSA.

Its limits for the size and the exponent are ours too.

## Random bytes inside of AWS-LC

AWS-LC draws the salt of PSS itself, and no function in its headers takes one from the caller. So RSA is an exception to [[0003-randomness-from-the-caller]] too.

To write the padding ourselves would avoid it, and that is the code that we do not want. AWS-LC also draws numbers that hide the key while it signs, and the numbers for the test of the primes. None of them changes a result.

The package keeps `caps: []`. Blood cannot see what C code does, and a right that every program grants would say nothing about the few with RSA. The docs say it instead.

## What follows

The exception is as small as it can be, and it can end.

- The vectors of [[tools/vectors.sh]] run with AWS-LC, and pure Blood has to answer `Unsupported` for each of them.
- Pure Blood gets RSA only when the `std.crypto` of Blood has it in constant time. Then the exception ends, and nothing changes for users.
- Another algorithm without pure-Blood code is a new decision. It uses the same error and the same function.
