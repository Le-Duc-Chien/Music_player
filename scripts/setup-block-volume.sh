#!/usr/bin/env bash
# ==============================================================================
# My Music — Safe Cloud Block Volume Mount Script (Oracle Cloud Linux / Ubuntu)
#
# Safety guarantees:
#   - NEVER formats a disk that already contains a filesystem or data.
#   - Uses UUID in /etc/fstab with defaults,nofail,_netdev so VM reboots safely.
#   - Sets ownership to UID:GID 1001:1001 (non-root container user "mymusic").
#
# Usage:
#   sudo bash scripts/setup-block-volume.sh /dev/sdb [/srv/mymusic/storage]
# ==============================================================================

set -euo pipefail

DEVICE="${1:-}"
MOUNT_POINT="${2:-/srv/mymusic/storage}"
CONTAINER_UID=1001
CONTAINER_GID=1001

if [[ $EUID -ne 0 ]]; then
  echo "[ERROR] Please run as root (sudo)." >&2
  exit 1
fi

if [[ -z "$DEVICE" || ! -b "$DEVICE" ]]; then
  echo "Usage: sudo bash scripts/setup-block-volume.sh <block-device> [mount-point]" >&2
  echo "Example: sudo bash scripts/setup-block-volume.sh /dev/sdb /srv/mymusic/storage" >&2
  echo ""
  echo "Available block devices:"
  lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINT,TYPE
  exit 1
fi

# 1. Check if already mounted
if findmnt -rn -S "$DEVICE" >/dev/null 2>&1; then
  CURRENT_MNT=$(findmnt -rn -o TARGET -S "$DEVICE")
  echo "[INFO] Device $DEVICE is already mounted at $CURRENT_MNT."
else
  # 2. Detect existing filesystem — NEVER overwrite existing data
  EXISTING_FS=$(blkid -o value -s TYPE "$DEVICE" 2>/dev/null || true)

  if [[ -z "$EXISTING_FS" ]]; then
    echo "[WARN] No filesystem detected on $DEVICE."
    read -r -p "Are you 100% sure $DEVICE is a BRAND-NEW empty Block Volume to format as ext4? Type 'FORMAT' to continue: " CONFIRM
    if [[ "$CONFIRM" != "FORMAT" ]]; then
      echo "[ABORT] Formatting cancelled. No changes were made."
      exit 1
    fi
    echo "[INFO] Formatting $DEVICE as ext4..."
    mkfs.ext4 -L mymusic-storage "$DEVICE"
  else
    echo "[INFO] Existing filesystem detected on $DEVICE ($EXISTING_FS). Preserving data (NO format)."
  fi

  # 3. Create mount point and mount
  mkdir -p "$MOUNT_POINT"
  mount "$DEVICE" "$MOUNT_POINT"
  echo "[OK] Mounted $DEVICE at $MOUNT_POINT."
fi

# 4. Persist mount in /etc/fstab using UUID + nofail,_netdev
UUID=$(blkid -o value -s UUID "$DEVICE")
if [[ -z "$UUID" ]]; then
  echo "[ERROR] Could not read UUID for $DEVICE." >&2
  exit 1
fi

if grep -q "$UUID" /etc/fstab; then
  echo "[INFO] /etc/fstab already contains UUID=$UUID."
else
  cp /etc/fstab "/etc/fstab.bak.$(date +%Y%m%d%H%M%S)"
  echo "UUID=$UUID $MOUNT_POINT ext4 defaults,nofail,_netdev 0 2" >> /etc/fstab
  echo "[OK] Added persistent mount entry to /etc/fstab."
fi

# 5. Create My Music storage buckets and assign non-root container ownership
mkdir -p \
  "$MOUNT_POINT/music" \
  "$MOUNT_POINT/covers/embedded" \
  "$MOUNT_POINT/covers/manual" \
  "$MOUNT_POINT/temp" \
  "$MOUNT_POINT/quarantine" \
  "$MOUNT_POINT/trash"

chown -R "${CONTAINER_UID}:${CONTAINER_GID}" "$MOUNT_POINT"
chmod -R 750 "$MOUNT_POINT"

echo ""
echo "=== Block Volume Verification ==="
df -h "$MOUNT_POINT"
ls -ld "$MOUNT_POINT" "$MOUNT_POINT/music" "$MOUNT_POINT/trash"
echo "[DONE] Cloud Block Volume is ready at $MOUNT_POINT."
