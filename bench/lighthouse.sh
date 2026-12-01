#!/usr/bin/env bash
set -euo pipefail

URL="${1:?Usage: bash bench/lighthouse.sh <deployed-url>}"
mkdir -p bench/results

npx --yes lighthouse "$URL" \
  --output=json \
  --output-path=bench/results/lighthouse.json \
  --chrome-flags="--headless --no-sandbox" \
  --only-categories=performance
