#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

export LOCAL_DEV_PLATFORM="${LOCAL_DEV_PLATFORM:-1}"

if [[ "${SKIP_LOCAL_DB:-0}" != "1" ]]; then
  if ! "$ROOT_DIR/scripts/db/start-local-db.sh"; then
    echo "Local PostgreSQL was not started; falling back to built-in mock data for this dev run."
    export SUDA_DATABASE_URL=""
  fi
fi

cd "$ROOT_DIR"

concurrently -n "server,client" -c "blue,green" \
  "npm run dev:server" \
  "npm run dev:client"
