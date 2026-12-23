#!/usr/bin/env bash
# Re-runs the manual exploration with curl and saves full responses (status, headers, body).
# Usage: bash scripts/capture-evidence.sh     (Windows: run it in Git Bash)
set -u
BASE="${LIQUID_API_BASE_URL:-https://blockstream.info/liquid/api}"
HASH=641d48c6cb93500d1773a8ceb9bdf6766aa921a43b30e77cacd01bf3cde97e78
TX=5ce71ca4d9d674cd27e33fda434914fc84f8390ae79c578989b3e6b95f7c94b7
LBTC=6f0279e9ed041c3d710a9f57d0c02928416460c4b722ae3457a11eec381c526d
UNKNOWN=0000000000000000000000000000000000000000000000000000000000000001
OUT="docs/evidence/$(date +%Y-%m-%d-%H%M%S)-curl.txt"

for path in \
  /block-height/3000009 "/block/$HASH" "/block/$HASH/txids" "/tx/$TX" "/tx/$TX/status" /blocks/tip/height \
  /block/not-a-hash /block/641d48c6 /tx/zzzz /block-height/abc /block-height/-1 \
  "/block/$UNKNOWN" "/tx/$UNKNOWN" /block-height/999999999 \
  "/tx/$UNKNOWN/status" /tx/zzzz/status "/block/$UNKNOWN/status" "/block/$UNKNOWN/txids" \
  "/asset/$UNKNOWN" "/asset/$LBTC/supply/notaformat" \
  "/assets/registry?sort_field=bogus" "/assets/registry?limit=101"
do
  response=$(curl -sS -i --max-time 15 "$BASE$path" 2>&1)
  printf '=== %s  GET %s\n%s\n\n' "$(date '+%Y-%m-%d %H:%M:%S %z')" "$BASE$path" "$response" >> "$OUT"
  status=$(printf '%s\n' "$response" | awk '/^HTTP/{s=$2} END{print s}')
  echo "${status:-ERR}  $path"
  if [ "$status" = 429 ]; then echo "Rate limited: stopping. See Retry-After in $OUT"; exit 1; fi
  sleep 1
done
echo "Saved $OUT"
