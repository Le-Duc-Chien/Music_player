#!/bin/sh
set -e

echo "[my-music-server] Running Prisma migrations (migrate deploy — non-destructive)..."
npx prisma migrate deploy

echo "[my-music-server] Starting production API server..."
exec "$@"
