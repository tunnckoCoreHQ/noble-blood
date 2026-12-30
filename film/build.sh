#!/usr/bin/env bash
# Puts the film into a checkout of bloodshot and builds it there. The README beside this file says the rest.
#   film/build.sh <bloodshot checkout>
# WITH is a command that gives the build its tools, such as a script that enters a Nix shell.
set -euo pipefail
film=$(cd "$(dirname "$0")" && pwd)
bloodshot=$(cd "${1:?the folder of a bloodshot checkout}" && pwd)
mkdir -p "$bloodshot/assets/poster"
cp "$film"/poster_*.blood "$bloodshot/src/examples/flagship/"
cp -r "$film/fonts" "$bloodshot/assets/poster/"
cd "$bloodshot" && ${WITH:-} nice -n 15 ./scripts/bloodshot build poster_film
