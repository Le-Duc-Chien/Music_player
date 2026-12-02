#!/usr/bin/env bash
# ==============================================================================
# My Music — Cloud VM Firewall & SSH Security Hardening Script (Ubuntu 24.04)
#
# Safety guarantees:
#   - Allows SSH (22), HTTP (80), HTTPS (443 TCP/UDP) ONLY.
#   - Refuses to disable SSH PasswordAuthentication unless at least one valid
#     SSH public key exists in authorized_keys (prevents admin lockout!).
#   - Never exposes PostgreSQL (5432) or Backend (3001).
#
# Usage:
#   sudo bash scripts/security-hardening-vm.sh [optional-admin-cidr-for-ssh]
# ==============================================================================

set -euo pipefail

ADMIN_SSH_CIDR="${1:-}"

if [[ $EUID -ne 0 ]]; then
  echo "[ERROR] Run this script with sudo." >&2
  exit 1
fi

echo "=== [1/3] Configuring UFW Firewall ==="
ufw default deny incoming
ufw default allow outgoing

if [[ -n "$ADMIN_SSH_CIDR" ]]; then
  ufw allow from "$ADMIN_SSH_CIDR" to any port 22 proto tcp comment "Restricted Admin SSH"
else
  ufw allow 22/tcp comment "SSH (Key-based only)"
fi

ufw allow 80/tcp comment "HTTP (Redirect & Let's Encrypt ACME)"
ufw allow 443/tcp comment "HTTPS"
ufw allow 443/udp comment "HTTP/3 QUIC"

ufw --force enable
ufw status verbose

echo ""
echo "=== [2/3] Verifying SSH Authorized Keys Before Hardening ==="
TARGET_USER="${SUDO_USER:-ubuntu}"
AUTH_KEYS="/home/${TARGET_USER}/.ssh/authorized_keys"

if [[ -s "$AUTH_KEYS" ]] && grep -qE "^ssh-(rsa|ed25519|ecdsa)" "$AUTH_KEYS"; then
  echo "[OK] Valid SSH public key found in $AUTH_KEYS."
  cat <<'EOF' > /etc/ssh/sshd_config.d/99-mymusic-hardening.conf
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
MaxAuthTries 4
X11Forwarding no
EOF
  sshd -t
  systemctl reload ssh || systemctl reload sshd
  echo "[OK] SSH hardened: PasswordAuthentication=no, PermitRootLogin=no."
else
  echo "[WARN] No valid SSH public key found in $AUTH_KEYS."
  echo "       Skipping PasswordAuthentication=no to prevent locking you out!"
fi

echo ""
echo "=== [3/3] Checking Listening Ports ==="
ss -tulpn | grep -E ":(22|80|443|3001|5432)\b" || true
echo "[DONE] Firewall & SSH security checks completed."
