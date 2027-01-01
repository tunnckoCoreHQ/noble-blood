# Decisions

Each page in this folder records one decision that is hard to reverse, with the reason for it. Read the decision before you change what it decided.

A page is `NNNN-<slug>.md`, and this page lists it with one line. A decision that changed stays in the folder, and its page names the decision that replaced it.

- [[0001-one-api-over-any-implementation]]: the four rules that let us replace an implementation without a change for users
- [[0002-linear-secret-keys]]: why a secret key that nobody wipes does not compile
- [[0003-randomness-from-the-caller]]: why no package has a right to randomness, and the caller lends it
- [[0004-a-copy-of-blood-pq]]: why the arithmetic of ML-KEM and the combiner of X-Wing are a copy, and what happens when Blood has it
- [[0005-the-secret-key-of-slh-dsa]]: why the secret key of SLH-DSA leaves out the public root, and what that costs
- [[0006-aws-lc-by-default]]: why AWS-LC runs what it can, why the program says so in `main`, and what stays our code
- [[0007-our-own-code-for-ml-dsa]]: why ML-DSA is no copy of the draft for Blood, and what happens when Blood has it
- [[0008-the-reference-code-of-argon2]]: why `noble_blood.awslc` links the C code of Argon2, which is not a part of AWS-LC
- [[0009-rsa-only-in-aws-lc]]: why RSA has no pure-Blood code, and how a program notices
