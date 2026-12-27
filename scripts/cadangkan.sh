#!/usr/bin/env bash
# Salin basis data tanpa menghentikan aplikasi. Pakai: ./scripts/cadangkan.sh [FOLDER]
set -euo pipefail
cd "$(dirname "$0")/.."

folder="${1:-cadangan}"
umask 077
mkdir -p "$folder"

# Namanya dipesan dulu dengan berkas kosong, supaya cadangan di detik yang sama tidak saling menimpa.
until berkas="$folder/paski-$(date +%Y%m%d-%H%M%S).db" && (set -o noclobber && : >"$berkas") 2>/dev/null; do
  [ -e "$berkas" ] || { echo "Folder $folder tidak bisa ditulisi." >&2; exit 1; }
  sleep 1
done

trap 'rm -f "$berkas.sementara"; [ -s "$berkas" ] || rm -f "$berkas"' EXIT
docker compose exec -T paski node server/src/cli.ts cadangkan >"$berkas.sementara"
mv "$berkas.sementara" "$berkas"
echo "Tersimpan: $berkas ($(du -h "$berkas" | cut -f1))"
