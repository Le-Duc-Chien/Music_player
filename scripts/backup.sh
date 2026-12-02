#!/usr/bin/env bash
# ==============================================================================
# My Music — 0 USD Automated Backup Script (PostgreSQL + Optional Storage Tar)
#
# Creates compressed PostgreSQL custom dump (pg_dump -Fc) with automatic
# retention cleanup. Designed for cron on Oracle Cloud Always Free VM.
#
# Usage:
#   bash scripts/backup.sh                 # Database backup only
#   bash scripts/backup.sh --with-storage  # Database + music storage archive
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
ENV_FILE="${PROJECT_DIR}/.env.production"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "[ERROR] Missing $ENV_FILE" >&2
  exit 1
fi

# Load non-comment variables safely
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

BACKUP_DIR="${BACKUP_DIR:-/srv/mymusic/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
POSTGRES_USER="${POSTGRES_USER:-mymusic}"
POSTGRES_DB="${POSTGRES_DB:-mymusic}"
HOST_STORAGE_PATH="${HOST_STORAGE_PATH:-/srv/mymusic/storage}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

DB_BACKUP_FILE="${BACKUP_DIR}/mymusic_db_${TIMESTAMP}.dump"

echo "[backup] Dumping PostgreSQL database '${POSTGRES_DB}'..."
docker exec mymusic-postgres pg_dump \
  -U "$POSTGRES_USER" \
  -d "$POSTGRES_DB" \
  --format=custom \
  --no-owner \
  --no-privileges \
  > "$DB_BACKUP_FILE"

if [[ ! -s "$DB_BACKUP_FILE" ]]; then
  echo "[ERROR] Backup file is empty! Removing $DB_BACKUP_FILE." >&2
  rm -f "$DB_BACKUP_FILE"
  exit 1
fi

chmod 600 "$DB_BACKUP_FILE"
echo "[backup] Database backup created: $DB_BACKUP_FILE ($(du -h "$DB_BACKUP_FILE" | cut -f1))"

if [[ "${1:-}" == "--with-storage" ]]; then
  STORAGE_BACKUP_FILE="${BACKUP_DIR}/mymusic_storage_${TIMESTAMP}.tar.gz"
  echo "[backup] Archiving storage directory '${HOST_STORAGE_PATH}' (excluding temp/)..."
  tar -czf "$STORAGE_BACKUP_FILE" \
    --exclude="temp/*" \
    -C "$(dirname "$HOST_STORAGE_PATH")" \
    "$(basename "$HOST_STORAGE_PATH")"
  chmod 600 "$STORAGE_BACKUP_FILE"
  echo "[backup] Storage archive created: $STORAGE_BACKUP_FILE ($(du -h "$STORAGE_BACKUP_FILE" | cut -f1))"
fi

# Retention cleanup
echo "[backup] Pruning backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -type f \( -name "mymusic_db_*.dump" -o -name "mymusic_storage_*.tar.gz" \) -mtime +"$RETENTION_DAYS" -delete

echo "[backup] Completed successfully."
