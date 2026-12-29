# Multi-stage Production Dockerfile for Vondic Native Backend (VPHP v1.1.0 -> Linux ELF)
# Build context: repository root (..)
FROM rust:1.83-bookworm AS builder

RUN apt-get update && apt-get install -y --no-install-recommends \
      g++ libssl-dev ca-certificates curl && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /src
COPY vphp.cfg ./
COPY backend/ ./backend/
COPY vphp/ ./vphp/

# Build native Linux vphpc if source exists, otherwise download official release binary
RUN if [ -f vphp/vphp/Cargo.toml ]; then \
      cd vphp/vphp && cargo build --release && cp target/release/vphpc /usr/local/bin/vphpc; \
    else \
      curl -fsSL "https://github.com/KnopMops/vondic-new/releases/download/vphpc/vphpc-linux-x64" -o /usr/local/bin/vphpc && chmod +x /usr/local/bin/vphpc; \
    fi

# Ensure empty .env placeholder during image build (real secrets injected at runtime via env_file)
RUN touch /src/.env && \
    vphpc build --prod --target linux -o /src/build/vondic-server

# Minimal runtime image (no PHP, no Rust, no compiler toolchain)
FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
      libssl3 ca-certificates curl && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=builder /src/build/vondic-server /app/vondic-server
COPY --from=builder /src/vphp.cfg /app/vphp.cfg

RUN mkdir -p /app/media /app/logs

EXPOSE 8080 8081

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8080/health || exit 1

CMD ["/app/vondic-server"]
