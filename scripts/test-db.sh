#!/usr/bin/env bash
# Aplica as migrações num PostgreSQL local limpo e roda os testes pgTAP de RLS.
# Requer: PostgreSQL 16 com PostGIS e pgTAP (pacotes postgresql-16-postgis-3 e postgresql-16-pgtap).
# Variáveis: PGHOST, PGPORT, PGUSER, PGPASSWORD (padrão: socket local, usuário postgres).
set -euo pipefail

cd "$(dirname "$0")/.."
DB="${TEST_DB:-resolve_ai_test}"
PSQL=(psql -v ON_ERROR_STOP=1 -q -X)

"${PSQL[@]}" -d postgres -c "drop database if exists $DB" -c "create database $DB"
"${PSQL[@]}" -d "$DB" -f supabase/tests/local/auth_stub.sql
for f in supabase/migrations/*.sql; do
  echo "aplicando $f"
  "${PSQL[@]}" -d "$DB" -f "$f"
done
"${PSQL[@]}" -d "$DB" -c "create extension if not exists pgtap"

status=0
for t in supabase/tests/*.test.sql; do
  echo "testando $t"
  out=$(psql -X -q -t -A -d "$DB" -f "$t" 2>&1 | grep -E "^(ok|not ok|#|1\.\.|ERROR|psql)" ) || status=1
  echo "$out"
  if grep -qE '^not ok|Looks like you|ERROR' <<<"$out"; then status=1; fi
done

"${PSQL[@]}" -d postgres -c "drop database if exists $DB"
exit $status
