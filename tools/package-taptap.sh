#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

output=${1:-deployment/emberspeaker-taptap-h5.zip}
mkdir -p "$(dirname "$output")"
staging=$(mktemp -d "$(dirname "$output")/.taptap.XXXXXX")
trap 'rm -rf "$staging"' EXIT

npm test
npm run build
test -f dist/index.html
cp -R dist "$staging/emberspeaker"
(
  cd "$staging"
  zip -q -r game.zip emberspeaker -x '*.DS_Store'
  unzip -tq game.zip
)
mv -f "$staging/game.zip" "$output"
printf '%s\n' "$output"
