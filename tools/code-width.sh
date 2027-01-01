#!/usr/bin/env bash
# Fails on a line of more than 80 characters in a code block of the README or of docs. The box for code on the site
# fits 80, so a longer line would wrap on a desktop too. On a phone it wraps, as site/theme.css says.
#
#   bash tools/code-width.sh
set -euo pipefail

cd "$(dirname "$0")/.."
git ls-files -z README.md 'docs/*.md' | xargs -0 awk '
  FNR == 1 { code = 0 }
  /^ *```/ { code = !code; next }
  code && length > 80 { print FILENAME ":" FNR ": " length " characters, and a code block takes 80"; long = 1 }
  END { exit long }
' >&2
