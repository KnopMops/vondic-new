# Multi-stage Production Dockerfile for Vondic Frontend (React 19 + Vite -> Nginx)
# Build context: repository root (..)
FROM node:22-alpine AS builder

WORKDIR /web
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm ci --no-audit --no-fund

COPY frontend/ ./
# Empty VITE_API_BASE / relative WS path so Nginx reverse-proxies seamlessly on any domain
ARG VITE_API_BASE=""
ARG VITE_WS_URL=""
ENV VITE_API_BASE=$VITE_API_BASE
ENV VITE_WS_URL=$VITE_WS_URL
RUN npm run build

FROM nginx:1.27-alpine

RUN rm -f /etc/nginx/conf.d/default.conf
COPY deploy/nginx-docker.conf /etc/nginx/conf.d/vondic.conf
COPY --from=builder /web/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=20s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null 2>&1 || exit 1
