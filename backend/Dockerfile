# Unified Multi-stage Production Dockerfile for Vondic (Frontend SPA + Native VPHP Backend in ONE container)
# Build context: repository root (..)

# Stage 1: Build Frontend SPA (React 19 + TypeScript + Vite)
FROM node:22-alpine AS frontend-builder

WORKDIR /web
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm ci --no-audit --no-fund

COPY frontend/ ./
ARG VITE_API_URL=""
ARG VITE_WS_URL=""
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_WS_URL=$VITE_WS_URL
RUN npm run build

# Stage 2: Build Native Linux VPHP Backend Binary
FROM rust:1.83-bookworm AS backend-builder

RUN apt-get update && apt-get install -y --no-install-recommends \
      g++ libssl-dev ca-certificates curl && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /src
COPY vphp.cfg ./
COPY backend/ ./backend/
COPY vphp/ ./vphp/

RUN if [ -f vphp/vphp/Cargo.toml ]; then \
      cd vphp/vphp && cargo build --release && cp target/release/vphpc /usr/local/bin/vphpc; \
    else \
      curl -fsSL "https://github.com/KnopMops/vondic-new/releases/download/vphpc/vphpc-linux-x64" -o /usr/local/bin/vphpc && chmod +x /usr/local/bin/vphpc; \
    fi

# Empty placeholder .env at build time; real secrets come from docker-compose env_file at runtime
RUN touch /src/.env && \
    vphpc build --prod --target linux -o /src/build/vondic-server

# Stage 3: Unified Minimal Production Runtime (vondic-server serves frontend/dist + API + WebSocket)
FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
      libssl3 ca-certificates curl && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=backend-builder /src/build/vondic-server /app/vondic-server
COPY --from=backend-builder /src/vphp.cfg /app/vphp.cfg
COPY --from=frontend-builder /web/dist /app/frontend/dist

RUN mkdir -p /app/media /app/logs

EXPOSE 8080 8081

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8080/health || exit 1

CMD ["/app/vondic-server"]
