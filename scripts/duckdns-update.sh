#!/usr/bin/env bash
# ==============================================================================
# My Music — Cloud-Only DuckDNS Dynamic DNS Updater (0 USD — Hardened FIND-015)
#
# Passes URL via curl stdin (-K -) so DUCKDNS_TOKEN NEVER appears in `ps aux`
# or `/proc/<pid>/cmdline`.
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

# Pass URL via stdin (-K -) so token is never exposed in process arguments (FIND-015)
RESPONSE="$(printf 'url = "https://www.duckdns.org/update?domains=%s&token=%s&ip="\n' "$DUCKDNS_SUBDOMAIN" "$DUCKDNS_TOKEN" | curl -fsS --max-time 15 -K -)"

if [[ "$RESPONSE" == "OK" ]]; then
  echo "[duckdns] $(date -Is) OK — ${DUCKDNS_SUBDOMAIN}.duckdns.org updated."
else
  echo "[duckdns] $(date -Is) FAILED — unexpected response: ${RESPONSE}" >&2
  exit 1
fi
