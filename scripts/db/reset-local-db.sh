#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

cd "$ROOT_DIR"

echo "Stopping PostgreSQL and deleting local database volume..."
docker compose -p siwei-compliance down -v

echo "Recreating database from schema and seed data..."
"$ROOT_DIR/scripts/db/start-local-db.sh"
