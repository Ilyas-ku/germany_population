#!/usr/bin/env bash
# Download Zensus 2022 grid data (+ Zensus 2011 1 km grid) and BKG VG250 boundaries into $1 (default ./raw).
set -euo pipefail
RAW="${1:-raw}"
HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$RAW/dl" "$RAW/km1" "$RAW/m100" "$RAW/vg"
cd "$RAW/dl"
grep -v '^#' "$HERE/sources.txt" | xargs -P 6 -n 1 curl -sSLO --retry 3
for f in *.zip; do unzip -o -q -j "$f" "*1km*.csv" -d ../km1 2>/dev/null || true; done
unzip -o -q -j Zensus2022_Bevoelkerungszahl.zip "*100m*.csv" -d ../m100
cd ../vg
curl -sSL -o vg.zip https://daten.gdz.bkg.bund.de/produkte/vg/vg250-ew_ebenen_1231/aktuell/vg250-ew_12-31.utm32s.gpkg.ebenen.zip
unzip -o -q vg.zip
