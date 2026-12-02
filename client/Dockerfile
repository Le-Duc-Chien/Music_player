# ==============================================================================
# My Music Frontend + Caddy Reverse Proxy — Hardened Multi-Stage Dockerfile
# - Pinned base images (node:22.14-alpine, caddy:2.9.1-alpine)
# - Runs Caddy as non-root user (uid 1000) with minimal NET_BIND_SERVICE cap
# ==============================================================================

FROM node:22.14-alpine AS builder
WORKDIR /app

ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
COPY public ./public

RUN npm run build

FROM caddy:2.9.1-alpine AS runner

RUN addgroup -g 1000 -S caddyuser \
    && adduser -u 1000 -S caddyuser -G caddyuser \
    && mkdir -p /srv/www /data/logs /config \
    && chown -R caddyuser:caddyuser /srv/www /data /config

COPY --from=builder --chown=caddyuser:caddyuser /app/dist /srv/www

USER caddyuser

EXPOSE 80 443 443/udp

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:80/healthz >/dev/null 2>&1 || exit 1
