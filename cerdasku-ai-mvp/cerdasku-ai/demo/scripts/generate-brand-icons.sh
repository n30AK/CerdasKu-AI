#!/usr/bin/env bash
# Regenerate web and Android sizes from the selected original logo.
# Requires ImageMagick 6's `convert`. The maskable/adaptive artwork has a
# transparent margin and is deliberately smaller so launcher masks cannot cut
# off Nara's ears or wings. The original file is never overwritten.
set -euo pipefail
app_root="$(cd "$(dirname "$0")/../.." && pwd)"
source="$app_root/demo/assets/cerdasku-logo.png"
web="$app_root/demo/assets/icons"
res="$app_root/android/app/src/main/res"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$web" "$res/drawable-nodpi"

# Preserve the full chosen image for ordinary icons and the in-app brand.
for size in 16 32 96 180 192 512; do
  convert "$source" -strip -resize "${size}x${size}!" -depth 8 "$web/icon-$size.png"
done
convert "$source" -strip -define icon:auto-resize=48,32,16 "$web/favicon.ico"
cp "$web/icon-192.png" "$res/drawable-nodpi/cerdasku_logo.png"

# Feather only the outer background of the scaled artwork into the flat gold
# adaptive background. This retains the original owl without a hard seam or
# an automatic cutout around the feathers. 62% sizing keeps the artwork within
# Android's smaller 66/108 dp safe circle and web's 80% maskable safe zone.
convert "$source" -resize 992x992 -strip -alpha on \
  \( +clone -alpha extract -fill black -colorize 100 -fill white \
     -draw 'roundrectangle 27,27 965,965 27,27' -blur 0x16 \) \
  -alpha off -compose CopyOpacity -composite "$tmp/layer.png"
convert -size 1600x1600 xc:none "$tmp/layer.png" -gravity center -compose over -composite "$tmp/foreground.png"
convert -size 1600x1600 xc:'#f7bd41' "$tmp/foreground.png" -compose over -composite "$tmp/maskable.png"
convert "$tmp/maskable.png" -strip -resize 512x512 -depth 8 "$web/icon-maskable-512.png"

for density in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
  case "$density" in
    mdpi) size=48; foreground=108 ;;
    hdpi) size=72; foreground=162 ;;
    xhdpi) size=96; foreground=216 ;;
    xxhdpi) size=144; foreground=324 ;;
    xxxhdpi) size=192; foreground=432 ;;
  esac
  dir="$res/mipmap-$density"
  mkdir -p "$dir"
  convert "$source" -strip -resize "${size}x${size}!" -depth 8 "$dir/ic_launcher.png"
  convert "$tmp/foreground.png" -strip -resize "${foreground}x${foreground}!" -depth 8 "$dir/ic_launcher_foreground.png"
  # Legacy round resource, also kept as a fallback for unusual launchers.
  center=$((size / 2))
  convert -size "${size}x${size}" xc:none -fill white -draw "circle $center,$center $center,0" "$tmp/round-mask.png"
  convert "$tmp/maskable.png" -resize "${size}x${size}!" "$tmp/round-mask.png" \
    -alpha off -compose CopyOpacity -composite -strip -depth 8 "$dir/ic_launcher_round.png"
done
printf 'Generated web and Android logo sizes from %s\n' "$source"
