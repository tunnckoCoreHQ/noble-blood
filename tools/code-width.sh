#!/usr/bin/env bash
# Fails on a line that is too long in a code block of the README or of docs. A line of Blood has at most 50 characters,
# which fit on a phone of 390 px, unless it has a URL. Any other line has at most 80, which fit on a desktop, and wraps
# on a phone as site/theme.css says.
#
#   bash tools/code-width.sh
set -euo pipefail

cd "$(dirname "$0")/.."
git ls-files -z README.md 'docs/*.md' | xargs -0 awk '
  FNR == 1 { most = 0 }
  /^ *```/ { most = most ? 0 : /rust/ ? 50 : 80; next }
  most && length > most && !(/:\/\// && length <= 80) { print FILENAME ":" FNR ": " length " characters, and this code block takes " most; long = 1 }
  END { exit long }
' >&2
