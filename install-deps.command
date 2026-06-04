#!/usr/bin/env bash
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

log "当前目录: $(pwd)"
log "Node 版本: $(node -v)"
log "npm 版本: $(npm -v)"
log "日志文件: $LOG_FILE"
log
log "准备安装依赖，这一步可能需要几分钟..."

if [ -d node_modules ]; then
  BACKUP_DIR="node_modules.partial.$(date +%s)"
  log "发现旧的 node_modules，先备份为: $BACKUP_DIR"
  mv node_modules "$BACKUP_DIR"
fi

log "开始按 package-lock.json 干净安装依赖..."
run npm ci --no-audit --no-fund
run node ./scripts/ensure-rollup-optional.js

log
log "依赖安装完成。开始做基础类型检查..."
run npm run type:check

log
log "完成。可以回到 Codex 继续。"
read -r -p "按回车关闭窗口..."
