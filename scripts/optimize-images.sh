#!/bin/sh
# Regenerates AVIF and WebP copies of the public illustrations next to each JPEG.
# Needs ffmpeg with libsvtav1 and cwebp (brew install ffmpeg webp). The JPEG stays as the fallback.
set -eu
for jpg in public/assets/catalog/*.jpg public/assets/resort.jpg public/assets/room.jpg; do
  base="${jpg%.jpg}"
  cwebp -quiet -q 75 -m 6 "$jpg" -o "$base.webp"
  ffmpeg -hide_banner -loglevel error -y -i "$jpg" -c:v libsvtav1 -crf 34 -frames:v 1 -pix_fmt yuv420p \
    -svtav1-params log-level=0 "$base.avif" 2>/dev/null
done
