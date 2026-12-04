#!/usr/bin/env bash
# Şemayı geçici bir yerel PostgreSQL'de kurar, örnek veriyi yükler ve güvenlik testlerini çalıştırır.
# Kullanım: npm run db:test   (PostgreSQL 15+ ikili dosyaları gerekir)
set -euo pipefail
cd "$(dirname "$0")/.."
BIN=${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}
DIR=$(mktemp -d); PORT=${PG_PORT:-54329}
cleanup(){ "$BIN/pg_ctl" -D "$DIR/data" stop -m fast >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
RUNAS=(); [ "$(id -u)" = 0 ] && { chown -R postgres "$DIR"; RUNAS=(runuser -u postgres --); }
"${RUNAS[@]}" "$BIN/initdb" -D "$DIR/data" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
"${RUNAS[@]}" "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f supabase/test/supabase-taklit.sql
for f in supabase/migrations/*.sql; do echo "göç: $f"; "${PSQL[@]}" -f "$f"; done
"${PSQL[@]}" -f supabase/seed.sql
"${PSQL[@]}" -tA -f supabase/test/rls-test.sql 2>&1 | sed "s/^psql:[^ ]* NOTICE:  /  /" | grep -vE "^(-|[0-9a-f-]{36})?$"
