#!/usr/bin/env bash
# ==============================================================================
# My Music — Production Deployment Script (Run on Oracle Cloud Always Free VM)
#
# Performs safety preflight checks before building and starting containers:
#   1. Verifies .env.production exists and has no CHANGE_ME placeholders.
#   2. Verifies HOST_STORAGE_PATH is mounted (prevents writing into root disk).
#   3. Builds multi-stage images & starts postgres -> backend (migrate deploy) -> caddy.
#   4. Verifies /api/health returns HTTP 200 OK.
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
ENV_FILE="${PROJECT_DIR}/.env.production"

cd "$PROJECT_DIR"

echo "=== [1/5] Checking production environment file ==="
if [[ ! -f "$ENV_FILE" ]]; then
  echo "[ERROR] $ENV_FILE not found. Copy .env.production.example and configure real secrets first." >&2
  exit 1
fi

if grep -q "CHANGE_ME" "$ENV_FILE"; then
  echo "[ERROR] $ENV_FILE still contains CHANGE_ME placeholders. Replace them before deploying." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

HOST_STORAGE_PATH="${HOST_STORAGE_PATH:-/srv/mymusic/storage}"

echo "=== [2/5] Checking Cloud Block Volume mount at $HOST_STORAGE_PATH ==="
if ! mountpoint -q "$HOST_STORAGE_PATH"; then
  echo "[WARN] $HOST_STORAGE_PATH is NOT a separate mountpoint!"
  if [[ "${ALLOW_NON_MOUNTPOINT:-false}" != "true" ]]; then
    echo "[ERROR] Refusing to deploy until Block Volume is mounted (run scripts/setup-block-volume.sh)." >&2
    echo "        To override intentionally on boot volume, run: ALLOW_NON_MOUNTPOINT=true bash scripts/deploy.sh" >&2
    exit 1
  fi
fi

df -h "$HOST_STORAGE_PATH"

echo "=== [3/5] Building production Docker images ==="
docker compose --env-file "$ENV_FILE" build

echo "=== [4/5] Starting services (PostgreSQL -> Backend migrations -> Caddy) ==="
docker compose --env-file "$ENV_FILE" up -d

echo "=== [5/5] Verifying service health ==="
for i in $(seq 1 20); do
  if docker exec mymusic-backend wget -qO- http://127.0.0.1:3001/api/health >/dev/null 2>&1; then
    echo "[OK] Backend health check passed:"
    docker exec mymusic-backend wget -qO- http://127.0.0.1:3001/api/health
    echo ""
    docker compose --env-file "$ENV_FILE" ps
    echo "[DONE] My Music is live!"
    exit 0
  fi
  echo "  Waiting for backend to become healthy ($i/20)..."
  sleep 3
done

echo "[ERROR] Backend failed to become healthy within 60 seconds. Check logs:" >&2
docker compose --env-file "$ENV_FILE" logs --tail=50 backend
exit 1
