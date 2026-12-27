#!/usr/bin/env bash
# Music, mux, share copy and review frames for the build-history film.
#   scripts/build-history/film-finish.sh [filmDir] [shareDir]
# filmDir holds film-video.mp4 + film-events.json from film.mjs.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
film="${1:-/Users/macbook01/Archive.noindex/purpl/build-history/film}"
share="${2:-/Users/macbook01/Documents/screenshots.noindex/claude/purpl-build-history}"
master="$(dirname "$film")/watch-it-get-built.mp4"
copy="$share/watch-it-get-built.mp4"
mkdir -p "$share"

python3 "$here/film-music.py" "$film/film-events.json" "$film/film-music.wav"

# master: the crf 14 render as is, plus AAC
ffmpeg -y -loglevel error -i "$film/film-video.mp4" -i "$film/film-music.wav" \
  -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart "$master"

# share copy under 25 MB: step crf up until it fits
for crf in 17 18 19 20 21 22; do
  ffmpeg -y -loglevel error -i "$master" -c:v libx264 -preset slow -crf "$crf" -pix_fmt yuv420p \
    -profile:v high -c:a aac -b:a 160k -movflags +faststart "$copy"
  size=$(stat -f %z "$copy")
  echo "share crf $crf: $size bytes"
  [ "$size" -lt 25000000 ] && break
done

# one review frame every 2 s
rm -rf "$share/film-frames" && mkdir -p "$share/film-frames"
ffmpeg -loglevel error -i "$copy" -vf "select='not(mod(n\\,120))',scale=1280:-1" -fps_mode vfr -q:v 3 "$share/film-frames/t%02d.jpg"
ls "$share/film-frames" | wc -l
