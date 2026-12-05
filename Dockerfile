# syntax=docker/dockerfile:1

FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Build sans dépendre d'une base live ; Prisma 7 génère le client TS pur en WASM.
ENV DB_DRIVER=memory
RUN npx prisma generate && npm run build

FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Code serveur compilé appartenant à root (lecture seule pour le processus node)
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/methodologie ./methodologie
COPY --from=builder /app/prisma ./prisma

# Seuls les dossiers de cache runtime et de fallback SQLite sont accessibles en écriture à node
RUN mkdir -p /app/.data /app/.next/cache && chown -R node:node /app/.data /app/.next/cache

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
