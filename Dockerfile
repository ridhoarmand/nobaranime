# ── Stage 1: Build client + server from one root project ──
FROM oven/bun:1-alpine AS builder
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY client ./client
COPY server ./server

ENV VITE_ANIME_API_BASE_URL="/api"
RUN bun run build

# ── Stage 2: Production Runtime (Single Unified Container) ──
# The server bundle is self-contained, so no node_modules are needed at runtime.
FROM oven/bun:1-alpine
WORKDIR /app

RUN apk add --no-cache curl

COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/client/dist ./client/dist

COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

ENV PORT=8000
ENV NODE_ENV=production
ENV CLIENT_DIST_PATH=/app/client/dist

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:8000/health || exit 1

ENTRYPOINT ["/docker-entrypoint.sh"]
CMD ["bun", "server/dist/index.js"]
