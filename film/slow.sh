#!/usr/bin/env bash
# Slows down the first plate, in place: `film/slow.sh track-wide.mp4`. At full speed its red bars pass a point 5 times
# a second, and the limit for flashes is 3. Each new frame is a blend of its neighbors.
# The tall plate goes at a third of the speed. It is also made larger, so that a lamp in the water is outside.
set -euo pipefail
case "$1" in
  *tall*) times=3; crop=",crop=iw*0.9:ih*0.9:0:0,scale=1080:1920:flags=lanczos" ;;
  *) times=2; crop="" ;;
esac
ffmpeg -v error -y -i "$1" -vf "setpts=$times*PTS,minterpolate=fps=60:mi_mode=blend,tpad=stop_mode=clone:stop=4$crop" -frames:v 144 \
  -c:v libx264 -crf 7 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv "${1%.mp4}.slow.mp4"
mv "${1%.mp4}.slow.mp4" "$1"
