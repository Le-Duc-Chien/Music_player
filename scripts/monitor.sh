#!/usr/bin/env bash
# ==============================================================================
# My Music — Zero-Cost Operational Security & Health Monitor (0 USD)
#
# Checks locally on the Cloud VM without sending sensitive data to third parties:
#   1. Backend API + PostgreSQL + Storage health (/api/health)
#   2. Root & Cloud Block Volume disk space usage (warns >= 85%)
#   3. TLS Certificate expiration countdown (warns < 21 days)
#   4. Docker container health & restart counts
#   5. Failed login attempts in last 24h ([SECURITY] AUTH_FAILED)
#
# Cron example (hourly):
#   0 * * * * /srv/mymusic/app/scripts/monitor.sh >> /var/log/mymusic-monitor.log 2>&1
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
ENV_FILE="${PROJECT_DIR}/.env.production"

if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

APP_DOMAIN="${APP_DOMAIN:-}"
HOST_STORAGE_PATH="${HOST_STORAGE_PATH:-/srv/mymusic/storage}"
DISK_WARN_PCT=85
CERT_WARN_DAYS=21
EXIT_CODE=0

echo "============================================================"
echo "[monitor] Timestamp: $(date -Is)"

# 1. API, PostgreSQL & Storage Health
if HEALTH_JSON="$(docker exec mymusic-backend wget -qO- http://127.0.0.1:3001/api/health 2>/dev/null)"; then
  echo "[OK] Health API: $HEALTH_JSON"
else
  echo "[ALERT] Backend /api/health FAILED!"
  EXIT_CODE=1
fi

# 2. Disk Space Monitoring
for TARGET in "/" "$HOST_STORAGE_PATH"; do
  if [[ -d "$TARGET" ]]; then
    PCT="$(df -P "$TARGET" | awk 'NR==2 {gsub("%",""); print $5}')"
    if [[ "$PCT" -ge "$DISK_WARN_PCT" ]]; then
      echo "[ALERT] Disk usage HIGH on ${TARGET}: ${PCT}% (>= ${DISK_WARN_PCT}%)"
      EXIT_CODE=1
    else
      echo "[OK] Disk usage on ${TARGET}: ${PCT}%"
    fi
  fi
done

# 3. Container Status & Restart Count Monitoring
for CTR in mymusic-postgres mymusic-backend mymusic-caddy; do
  STATUS="$(docker inspect -f '{{.State.Status}} (health={{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}, restarts={{.RestartCount}})' "$CTR" 2>/dev/null || echo 'MISSING')"
  RESTARTS="$(docker inspect -f '{{.RestartCount}}' "$CTR" 2>/dev/null || echo '999')"
  echo "[INFO] Container ${CTR}: ${STATUS}"
  if [[ "$STATUS" == "MISSING" || "$RESTARTS" -ge 5 ]]; then
    echo "[ALERT] Container ${CTR} abnormal state or high restarts (${RESTARTS})!"
    EXIT_CODE=1
  fi
done

# 4. TLS Certificate Expiration Monitoring (when APP_DOMAIN is a real domain)
if [[ -n "$APP_DOMAIN" && "$APP_DOMAIN" != ":80" ]]; then
  EXPIRY_DATE="$(echo | openssl s_client -servername "$APP_DOMAIN" -connect "${APP_DOMAIN}:443" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2 || true)"
  if [[ -n "$EXPIRY_DATE" ]]; then
    EXPIRY_EPOCH="$(date -d "$EXPIRY_DATE" +%s)"
    NOW_EPOCH="$(date +%s)"
    DAYS_LEFT="$(( (EXPIRY_EPOCH - NOW_EPOCH) / 86400 ))"
    if [[ "$DAYS_LEFT" -lt "$CERT_WARN_DAYS" ]]; then
      echo "[ALERT] TLS cert for ${APP_DOMAIN} expires in ${DAYS_LEFT} days (${EXPIRY_DATE})!"
      EXIT_CODE=1
    else
      echo "[OK] TLS cert for ${APP_DOMAIN} valid for ${DAYS_LEFT} days (expires ${EXPIRY_DATE})."
    fi
  else
    echo "[WARN] Could not inspect TLS certificate for ${APP_DOMAIN}."
  fi
fi

# 5. Failed Login Monitoring (last 24h from backend container logs)
FAILED_LOGINS="$(docker logs --since 24h mymusic-backend 2>&1 | grep -c '\[SECURITY\] AUTH_FAILED' || true)"
echo "[INFO] Failed login attempts (last 24h): ${FAILED_LOGINS}"
if [[ "$FAILED_LOGINS" -ge 25 ]]; then
  echo "[ALERT] High number of failed login attempts (${FAILED_LOGINS}) in last 24h!"
  EXIT_CODE=1
fi

exit "$EXIT_CODE"
