# Overview

One crypto API for Blood. Users write against our types, and underneath runs the native `std.crypto`, another package, or our own code. When Blood ships something native, we swap it in and users change nothing.

The rules that make this swap possible are in [[0001-one-api-over-any-implementation]].

Blood is pre-alpha, and nobody audited its cryptography or this library. So every page for users says that nobody should use it in production.

## The parts

The folder `site` builds the landing page and the docs from `docs`. The other parts are what the repo ships.

| Part | What it is |
| --- | --- |
| `pkg/core` | The package `noble.core`: the types and the errors that the other packages share. |
| `docs` | The documents for users and their agents. |
| `site` | The site, which publishes `docs` under `/docs`. |

### The packages to come

`pkg/core` is the only package so far, and it has no cryptography. Four more are planned: `pkg/hashes`, `pkg/ciphers`, `pkg/curves`, and `pkg/pq` for post-quantum algorithms.

Each comes in a pull request of its own. They are separate packages, because Blood checks a whole package, so a project approves the rights of code that it never calls.

### The names of the packages

Each package is named `noble.<folder>`, such as `noble.core` in `pkg/core`, and its namespace is the same.

Blood reserves the name `core`. A package called `core` passes `blood check` in this workspace, but `blood pkg lock` refuses it in every project outside. Blood also lets a fetched package use only its own name as namespace, so all packages have the prefix.

## The core

[[pkg/core/error.blood]] has the one error type of the library, and the check that every fixed-size format needs.

An error of `std.crypto` or of another package never reaches a user, so each package turns it into `noble.core.Error`. A new way to fail is a new case there.
