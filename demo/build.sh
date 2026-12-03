#!/bin/sh
# Builds the GitHub Pages try-it page: demo/ plus the extension's content
# scripts from chrome/, unchanged.
#   sh demo/build.sh _site
set -e
out=${1:-_site}
rm -rf "$out"
mkdir -p "$out/utils" "$out/content" "$out/styles"
cp demo/index.html demo/shim.js demo/lecture.js "$out/"
cp docs/demo.mp4 docs/editor-and-slides.mp4 "$out/"
cp chrome/utils/storage.js chrome/utils/keyHandler.js chrome/utils/screenshot.js "$out/utils/"
cp chrome/content/content.js "$out/content/"
cp chrome/styles/content.css "$out/styles/"
cp -r chrome/icons "$out/"
echo "built $out"
