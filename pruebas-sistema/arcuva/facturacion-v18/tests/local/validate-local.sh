#!/usr/bin/env bash
# Linux x64. All PostgreSQL data is newly created locally, no remote connections.
set -euo pipefail
HERE=$(cd -- "$(dirname -- "$0")" && pwd -P)
ROOT=$(cd "$HERE/../.." && pwd -P)
FN="$ROOT/supabase/functions/facturacion-autorizacion-homo-test"
PG="$HERE/node_modules/@embedded-postgres/linux-x64/native"
DENO="$HERE/node_modules/@deno/linux-x64-glibc/deno"
test -x "$PG/bin/initdb" && test -x "$DENO" || { echo "Run npm ci --ignore-scripts first"; exit 1; }
# The pinned binary package ships a manifest of relative library symlinks.
# npm ci --ignore-scripts leaves these unhydrated; hydrate this one reviewed step.
node "$HERE/node_modules/@embedded-postgres/linux-x64/scripts/hydrate-symlinks.js"
TMP=$(mktemp -d "$HERE/nextwork-v18-local.XXXXXX")
export LD_LIBRARY_PATH="$PG/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
DB="$TMP/pgdata"
started=0
cleanup(){
 if [ "$started" = 1 ]; then "$PG/bin/pg_ctl" -D "$DB" -m fast -w stop >/dev/null 2>&1 || true; fi
 rm -rf -- "$TMP"
}
trap cleanup EXIT
mkdir -p "$TMP/check"
cp "$FN/index.ts" "$FN/wsaa.ts" "$FN/core.mjs" "$TMP/check/"
sed 's#../supabase/functions/facturacion-autorizacion-homo-test/#./check/#g' "$ROOT/tests/runtime-harness.mjs" > "$TMP/runtime-harness.mjs"
export DENO_DIR="$TMP/deno-cache"
cd "$HERE"
"$DENO" check --cached-only --node-modules-dir=manual --no-lock "$TMP/check/index.ts"
"$DENO" run --cached-only --node-modules-dir=manual --no-lock --allow-env "$TMP/runtime-harness.mjs" --publicacion-controlada
# Full authorization suite: only in the isolated, temporary copy with mocked HTTP.
# The committed and deployable source remains locked.
grep -Fq 'const PUBLICACION_CONTROLADA: boolean = true;' "$TMP/check/index.ts"
sed -i 's/const PUBLICACION_CONTROLADA: boolean = true;/const PUBLICACION_CONTROLADA: boolean = false;/' "$TMP/check/index.ts"
"$DENO" check --cached-only --node-modules-dir=manual --no-lock "$TMP/check/index.ts"
"$DENO" run --cached-only --node-modules-dir=manual --no-lock --allow-env "$TMP/runtime-harness.mjs"
node --test "$ROOT/tests/core.test.mjs"
node --check "$ROOT/../facturacion.js"
"$PG/bin/initdb" -D "$DB" -U v18test --auth=trust --no-locale --encoding=UTF8 >/dev/null
# A port conflict aborts this script; do not connect to another server.
"$PG/bin/pg_ctl" -D "$DB" -l "$TMP/postgres.log" -o "-h 127.0.0.1 -k '' -p 55438" -w start
started=1
NEXTWORK_LOCAL_VALIDATION=disposable-cluster NEXTWORK_LOCAL_PGDATA="$DB" node "$HERE/validate-db.mjs"
