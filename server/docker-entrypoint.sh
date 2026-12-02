#!/bin/sh
set -e

# Migrations are executed by the dedicated 'migrate' job using the locked Prisma CLI
# (never via runtime `npx` downloads inside application replicas — FIND-002).
echo "[my-music-server] Starting hardened production API server..."
exec "$@"
