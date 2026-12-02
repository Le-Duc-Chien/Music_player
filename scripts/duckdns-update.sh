#!/usr/bin/env bash
# ==============================================================================
# My Music — Cloud-Only DuckDNS Dynamic DNS Updater (0 USD)
#
# Runs via cron on the Oracle Cloud VM itself (ZERO dependency on user's PC).
# Reads DUCKDNS_SUBDOMAIN and DUCKDNS_TOKEN from .env.production (chmod 600).
#
# Cron example (every 5 minutes):
#   */5 * * * * /srv/mymusic/app/scripts/duckdns-update.sh >> /var/log/mymusic-duckdns.log 2>&1
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
ENV_FILE="${PROJECT_DIR}/.env.production"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "[duckdns] ERROR: Missing $ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

if [[ -z "${DUCKDNS_SUBDOMAIN:-}" || -z "${DUCKDNS_TOKEN:-}" ]]; then
  echo "[duckdns] ERROR: Set DUCKDNS_SUBDOMAIN and DUCKDNS_TOKEN in .env.production." >&2
  exit 1
fi

# Never echo the token in logs
RESPONSE="$(curl -fsS --max-time 15 "https://www.duckdns.org/update?domains=${DUCKDNS_SUBDOMAIN}&token=${DUCKDNS_TOKEN}&ip=")"

if [[ "$RESPONSE" == "OK" ]]; then
  echo "[duckdns] $(date -Is) OK — ${DUCKDNS_SUBDOMAIN}.duckdns.org updated."
else
  echo "[duckdns] $(date -Is) FAILED — unexpected response: ${RESPONSE}" >&2
  exit 1
fi
