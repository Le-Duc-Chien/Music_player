# ==============================================================================
# My Music Frontend + Caddy Reverse Proxy — Multi-Stage Production Dockerfile
# Stage 1: Build static React + Vite SPA
# Stage 2: Serve SPA & reverse-proxy /api/* via Caddy 2 (Automatic HTTPS)
# ==============================================================================

FROM node:22-alpine AS builder
WORKDIR /app

ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
COPY public ./public

RUN npm run build

FROM caddy:2-alpine AS runner

COPY --from=builder /app/dist /srv/www

EXPOSE 80 443 443/udp

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:80/healthz >/dev/null 2>&1 || exit 1
