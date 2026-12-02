# ==============================================================================
# My Music Backend — Hardened Multi-Stage Dockerfile (ARM64 & AMD64)
# - Pinned base image (node:22.14-alpine)
# - Dedicated 'migrator' stage with locked Prisma CLI (ZERO runtime npx downloads)
# - Production 'runner' stage runs as non-root uid 1001 with zero dev dependencies
# ==============================================================================

FROM node:22.14-alpine AS deps
WORKDIR /app
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

FROM deps AS builder
COPY tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
RUN ./node_modules/.bin/prisma generate && npm run build

# Dedicated migration image (uses locked local Prisma CLI, never downloads from npm at runtime)
FROM deps AS migrator
RUN addgroup -g 1001 -S mymusic && adduser -u 1001 -S mymusic -G mymusic \
    && chown -R mymusic:mymusic /app
USER mymusic
ENTRYPOINT ["./node_modules/.bin/prisma"]
CMD ["migrate", "deploy"]

FROM node:22.14-alpine AS prod-deps
WORKDIR /app
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

FROM node:22.14-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3001
ENV HOST=0.0.0.0
ENV STORAGE_ROOT=/srv/mymusic/storage

# OpenSSL required by Prisma query engine; wget for container HEALTHCHECK
RUN apk add --no-cache openssl wget \
    && addgroup -g 1001 -S mymusic \
    && adduser -u 1001 -S mymusic -G mymusic \
    && mkdir -p /srv/mymusic/storage \
    && chown -R mymusic:mymusic /app /srv/mymusic/storage

COPY --from=prod-deps --chown=mymusic:mymusic /app/node_modules ./node_modules
COPY --from=builder --chown=mymusic:mymusic /app/dist ./dist
COPY --chown=mymusic:mymusic package.json ./package.json
COPY --chown=mymusic:mymusic prisma ./prisma
COPY --chown=mymusic:mymusic docker-entrypoint.sh ./docker-entrypoint.sh

RUN chmod +x ./docker-entrypoint.sh

USER mymusic

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/api/health >/dev/null 2>&1 || exit 1

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "dist/server.js"]
