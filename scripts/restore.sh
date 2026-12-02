#!/usr/bin/env bash
# ==============================================================================
# My Music — Safe Encrypted PostgreSQL Restore Script (FIND-012)
#
# Supports both AES-256-CBC encrypted backups (.dump.enc) and legacy (.dump).
# Usage:
#   bash scripts/restore.sh /srv/mymusic/backups/mymusic_db_YYYYMMDD_HHMMSS.dump.enc --confirm
# ==============================================================================

set -euo pipefail

BACKUP_FILE="${1:-}"
CONFIRM_FLAG="${2:-}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
ENV_FILE="${PROJECT_DIR}/.env.production"

if [[ -z "$BACKUP_FILE" || ! -f "$BACKUP_FILE" ]]; then
  echo "Usage: bash scripts/restore.sh <path-to-.dump.enc-file> --confirm" >&2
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
BACKUP_ENCRYPTION_KEY_FILE="${BACKUP_ENCRYPTION_KEY_FILE:-/etc/mymusic/backup.key}"

stream_dump() {
  if [[ "$BACKUP_FILE" == *.enc ]]; then
    if [[ ! -r "$BACKUP_ENCRYPTION_KEY_FILE" ]]; then
      echo "[ERROR] Missing BACKUP_ENCRYPTION_KEY_FILE ($BACKUP_ENCRYPTION_KEY_FILE)." >&2
      exit 1
    fi
    openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass "file:${BACKUP_ENCRYPTION_KEY_FILE}" -in "$BACKUP_FILE"
  else
    cat "$BACKUP_FILE"
  fi
}

echo "[restore] Validating dump archive..."
stream_dump | docker exec -i mymusic-postgres pg_restore --list >/dev/null

echo "[restore] Stopping backend container to prevent active writes..."
docker compose --env-file "$ENV_FILE" stop backend

echo "[restore] Restoring database '${POSTGRES_DB}' from ${BACKUP_FILE}..."
stream_dump | docker exec -i mymusic-postgres pg_restore \
  -U "$POSTGRES_USER" \
  -d "$POSTGRES_DB" \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges

echo "[restore] Restarting backend container..."
docker compose --env-file "$ENV_FILE" start backend

echo "[restore] Waiting for health check..."
sleep 5
docker exec mymusic-backend wget -qO- http://127.0.0.1:3001/api/health
echo ""
echo "[restore] Database restored and backend verified healthy."
