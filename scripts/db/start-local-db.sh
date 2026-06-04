#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE_FILE="$ROOT_DIR/docker-compose.yml"
DB_SERVICE="postgres"
DB_USER="siwei"
DB_NAME="siwei_compliance"

cd "$ROOT_DIR"

if ! docker info >/dev/null 2>&1; then
  echo "Docker Desktop is not reachable from this terminal."
  echo "Please make sure Docker Desktop is running, then run this script again."
  exit 1
fi

echo "Starting local PostgreSQL with Docker..."
docker compose -p siwei-compliance -f "$COMPOSE_FILE" up -d "$DB_SERVICE"

echo "Waiting for PostgreSQL to accept connections..."
for _ in {1..60}; do
  if docker compose -p siwei-compliance -f "$COMPOSE_FILE" exec -T "$DB_SERVICE" pg_isready -U "$DB_USER" -d "$DB_NAME" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

docker compose -p siwei-compliance -f "$COMPOSE_FILE" exec -T "$DB_SERVICE" pg_isready -U "$DB_USER" -d "$DB_NAME" >/dev/null

echo "Applying local schema..."
docker compose -p siwei-compliance -f "$COMPOSE_FILE" exec -T "$DB_SERVICE" psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 < "$ROOT_DIR/scripts/db/init.sql"

echo "Loading and refreshing demo seed data..."
docker compose -p siwei-compliance -f "$COMPOSE_FILE" exec -T "$DB_SERVICE" psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 < "$ROOT_DIR/scripts/db/seed.sql"

echo "Local database is ready: postgres://siwei:siwei_dev_password@127.0.0.1:5432/siwei_compliance"
