# ==============================================================================
# My Music Backend — Production Multi-Stage Dockerfile (ARM64 & AMD64)
# Runs as non-root user (uid 1001) with zero dev dependencies or source exposure
# ==============================================================================

FROM node:22-alpine AS deps
WORKDIR /app
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

FROM deps AS builder
COPY tsconfig.json ./
COPY src ./src
RUN npx prisma generate && npm run build

FROM node:22-alpine AS prod-deps
WORKDIR /app
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev && npx prisma generate

FROM node:22-alpine AS runner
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
