#!/usr/bin/env bash
# ==============================================================================
# My Music — Safe PostgreSQL Restore Script
#
# Usage:
#   bash scripts/restore.sh /srv/mymusic/backups/mymusic_db_YYYYMMDD_HHMMSS.dump --confirm
# ==============================================================================

set -euo pipefail

BACKUP_FILE="${1:-}"
CONFIRM_FLAG="${2:-}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
ENV_FILE="${PROJECT_DIR}/.env.production"

if [[ -z "$BACKUP_FILE" || ! -f "$BACKUP_FILE" ]]; then
  echo "Usage: bash scripts/restore.sh <path-to-.dump-file> --confirm" >&2
  exit 1
fi

if [[ "$CONFIRM_FLAG" != "--confirm" ]]; then
  echo "[ABORT] Restore overwrites current database data."
  echo "Re-run with --confirm after taking a fresh backup:"
  echo "  bash scripts/backup.sh"
  echo "  bash scripts/restore.sh \"$BACKUP_FILE\" --confirm"
  exit 1
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "[ERROR] Missing $ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

POSTGRES_USER="${POSTGRES_USER:-mymusic}"
POSTGRES_DB="${POSTGRES_DB:-mymusic}"

echo "[restore] Validating dump archive..."
docker exec -i mymusic-postgres pg_restore --list < "$BACKUP_FILE" >/dev/null

echo "[restore] Stopping backend container to prevent active writes..."
docker compose --env-file "$ENV_FILE" stop backend

echo "[restore] Restoring database '${POSTGRES_DB}' from ${BACKUP_FILE}..."
docker exec -i mymusic-postgres pg_restore \
  -U "$POSTGRES_USER" \
  -d "$POSTGRES_DB" \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  < "$BACKUP_FILE"

echo "[restore] Restarting backend container..."
docker compose --env-file "$ENV_FILE" start backend

echo "[restore] Waiting for health check..."
sleep 5
docker exec mymusic-backend wget -qO- http://127.0.0.1:3001/api/health
echo ""
echo "[restore] Database restored and backend verified healthy."
