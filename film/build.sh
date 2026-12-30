#!/usr/bin/env bash
# Puts the film into a checkout of bloodshot and builds it there. The README beside this file says the rest.
#   film/build.sh <bloodshot checkout> [noble_film|noble_crown]
set -euo pipefail
film=$(cd "$(dirname "$0")" && pwd)
bloodshot=$(cd "${1:?the folder of a bloodshot checkout}" && pwd)
mkdir -p "$bloodshot/assets/noble/plates"
rm -f "$bloodshot"/src/examples/flagship/noble_*.blood
cp "$film"/noble_*.blood "$bloodshot/src/examples/flagship/"
cp -r "$film/fonts" "$bloodshot/assets/noble/"
cd "$bloodshot" && ./scripts/bloodshot build "${2:-noble_film}"
