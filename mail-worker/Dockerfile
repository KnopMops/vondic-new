# Vondic Kafka Mail Worker (читает топик vondic.mail и доставляет письма через SMTP с ретраями и DLQ)
FROM node:22-alpine

WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev --no-audit --no-fund

COPY index.js ./

ENV NODE_ENV=production
CMD ["node", "index.js"]
