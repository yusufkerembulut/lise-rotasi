#!/usr/bin/env bash
# Supabase SQL Editor'a tek seferde yapıştırmak için tüm göçleri (+ isteğe bağlı örnek veri) birleştirir.
# Kullanım: npm run sql:birlestir            -> supabase/kurulum.sql (göçler + örnek veri)
#           npm run sql:birlestir -- --ornek-yok
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=supabase/kurulum.sql
{
  echo "-- OTOMATİK ÜRETİLDİ (npm run sql:birlestir). Elle düzenlemeyin; supabase/migrations'ı düzenleyin."
  echo "-- Yeni ve BOŞ bir Supabase projesinde SQL Editor'a yapıştırıp bir kez çalıştırın."
  echo "begin;"
  for f in supabase/migrations/*.sql; do echo; echo "-- ===== $f ====="; cat "$f"; done
  if [ "${1:-}" != "--ornek-yok" ]; then echo; echo "-- ===== supabase/seed.sql (örnek veri) ====="; cat supabase/seed.sql; fi
  echo; echo "commit;"
} > "$OUT"
echo "yazıldı: $OUT ($(wc -l < "$OUT") satır)"
