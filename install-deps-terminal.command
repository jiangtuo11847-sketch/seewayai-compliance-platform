#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"

LOG_FILE="$(pwd)/install-deps.log"
: > "$LOG_FILE"

log() {
  echo "$@" | tee -a "$LOG_FILE"
}

run() {
  "$@" 2>&1 | tee -a "$LOG_FILE"
  return "${PIPESTATUS[0]}"
}

log "Working directory: $(pwd)"
log "Node: $(node -v)"
log "npm: $(npm -v)"
log "Log file: $LOG_FILE"
log
log "Preparing dependency installation. This can take several minutes..."

if [ -d node_modules ]; then
  BACKUP_DIR="node_modules.partial.$(date +%s)"
  log "Found existing node_modules. Moving it to: $BACKUP_DIR"
  mv node_modules "$BACKUP_DIR"
fi

log "Installing dependencies from package-lock.json..."
run npm ci --no-audit --no-fund
run node ./scripts/ensure-rollup-optional.js

log
log "Dependencies installed. Running type check..."
run npm run type:check

log
log "Done. Return to Codex."
read -r -p "Press Enter to close this window..."
