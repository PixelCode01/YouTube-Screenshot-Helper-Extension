#!/bin/sh
set -eu
: "${CHROME_BINARY:?Set CHROME_BINARY to the Chrome for Testing executable}"
: "${DISPLAY:?Run the browser tests under xvfb-run}"

DEMO_DIR=$(mktemp -d)
export DEMO_DIR
trap 'rm -rf "$DEMO_DIR"' EXIT
sh demo/build.sh "$DEMO_DIR"
for suite in options players shortcuts editor chrome_native firefox_native; do
  echo "Running $suite"
  python -B "tests/$suite.py"
done
