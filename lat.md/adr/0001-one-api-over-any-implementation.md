# One API over any implementation

An algorithm can run on the native `std.crypto`, on another package, or on our own code, and a user cannot tell which. Four rules keep it so, and every package follows them.

The reason is Blood itself. It is pre-alpha, and its `std.crypto` grows and changes with each release. A project that calls it directly changes its code each time.

## Only our own types and errors are public

No public function, field, or error names a type of `std.crypto` or of another package. A package wraps such a type in one of its own, and turns each foreign error into `noble_blood.core.Error`.

One foreign type in a signature would tie every user to that implementation. The wrapper costs a few lines for each type, and a copy where Blood cannot hand the bytes over.

## Standard byte formats

Keys, signatures, and ciphertexts go in and out as bytes, in the format that the specification of the algorithm defines. No format is ours, and none is the memory layout of an implementation.

So a key that one implementation wrote is read by the next one, and by a library in another language. Where a specification allows several formats, the docs name the one that we use.

## The same test vectors for every implementation

An implementation replaces another one only after it passes the same test vectors, also the invalid ones. The vectors belong to the algorithm and not to an implementation, and the tests call the public API.

The invalid vectors matter most, because two implementations that agree on every valid signature can differ in what they refuse. Such a difference is a security bug for the user, and no valid vector shows it.

The vectors come from the specification or from a public collection, and the test names its source. A vector that our own code made proves nothing about our own code.

## We pick the implementation

Each algorithm has one implementation at a time, and we choose it. The API has no option, no layer, and no setting for it.

A choice would make every implementation public, and each user would have to judge cryptography to make it. The cost is that a user who needs a certain implementation has to call it directly.
