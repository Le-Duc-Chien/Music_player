#!/usr/bin/env bash
# ==============================================================================
# My Music — 0 USD Encrypted Automated Backup Script (FIND-012)
#
# Creates AES-256-CBC (PBKDF2 600k iterations) encrypted PostgreSQL custom dump
# and optional encrypted storage archive. Key is read from BACKUP_ENCRYPTION_KEY_FILE
# (chmod 600, stored outside the backup directory and never committed to Git).
#
# Usage:
#   bash scripts/backup.sh                 # Encrypted DB backup only
#   bash scripts/backup.sh --with-storage  # Encrypted DB + music storage archive
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
ENV_FILE="${PROJECT_DIR}/.env.production"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "[ERROR] Missing $ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

BACKUP_DIR="${BACKUP_DIR:-/srv/mymusic/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
POSTGRES_USER="${POSTGRES_USER:-mymusic}"
POSTGRES_DB="${POSTGRES_DB:-mymusic}"
HOST_STORAGE_PATH="${HOST_STORAGE_PATH:-/srv/mymusic/storage}"
BACKUP_ENCRYPTION_KEY_FILE="${BACKUP_ENCRYPTION_KEY_FILE:-/etc/mymusic/backup.key}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"

if [[ ! -r "$BACKUP_ENCRYPTION_KEY_FILE" || ! -s "$BACKUP_ENCRYPTION_KEY_FILE" ]]; then
  echo "[ERROR] Missing or unreadable BACKUP_ENCRYPTION_KEY_FILE ($BACKUP_ENCRYPTION_KEY_FILE)." >&2
  echo "        Generate once with: sudo mkdir -p /etc/mymusic && openssl rand -hex 32 | sudo tee /etc/mymusic/backup.key >/dev/null && sudo chmod 600 /etc/mymusic/backup.key" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

DB_BACKUP_FILE="${BACKUP_DIR}/mymusic_db_${TIMESTAMP}.dump.enc"

echo "[backup] Dumping & encrypting PostgreSQL database '${POSTGRES_DB}'..."
docker exec mymusic-postgres pg_dump \
  -U "$POSTGRES_USER" \
  -d "$POSTGRES_DB" \
  --format=custom \
  --no-owner \
  --no-privileges \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass "file:${BACKUP_ENCRYPTION_KEY_FILE}" \
  > "$DB_BACKUP_FILE"

if [[ ! -s "$DB_BACKUP_FILE" ]]; then
  echo "[ERROR] Encrypted backup file is empty! Removing $DB_BACKUP_FILE." >&2
  rm -f "$DB_BACKUP_FILE"
  exit 1
fi

chmod 600 "$DB_BACKUP_FILE"
echo "[backup] Encrypted DB backup created: $DB_BACKUP_FILE ($(du -h "$DB_BACKUP_FILE" | cut -f1))"

if [[ "${1:-}" == "--with-storage" ]]; then
  STORAGE_BACKUP_FILE="${BACKUP_DIR}/mymusic_storage_${TIMESTAMP}.tar.gz.enc"
  echo "[backup] Archiving & encrypting storage directory '${HOST_STORAGE_PATH}' (excluding temp/)..."
  tar -czf - \
    --exclude="temp/*" \
    -C "$(dirname "$HOST_STORAGE_PATH")" \
    "$(basename "$HOST_STORAGE_PATH")" \
    | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass "file:${BACKUP_ENCRYPTION_KEY_FILE}" \
    > "$STORAGE_BACKUP_FILE"
  chmod 600 "$STORAGE_BACKUP_FILE"
  echo "[backup] Encrypted storage archive created: $STORAGE_BACKUP_FILE ($(du -h "$STORAGE_BACKUP_FILE" | cut -f1))"
fi

# Retention cleanup
echo "[backup] Pruning backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -type f \( -name "mymusic_db_*.dump.enc" -o -name "mymusic_storage_*.tar.gz.enc" -o -name "mymusic_db_*.dump" \) -mtime +"$RETENTION_DAYS" -delete

echo "[backup] Completed successfully (encrypted at-rest)."
