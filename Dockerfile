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
RUN npm run build

FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
# Plafond heap V8 adapté au conteneur VPS (384 MiB RAM / 0 swap)
ENV NODE_OPTIONS="--max-old-space-size=220"

# Code serveur compilé appartenant à root (lecture seule pour le processus node)
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/methodologie ./methodologie
COPY --from=builder /app/prisma ./prisma

# Seuls les dossiers de cache runtime et de fallback SQLite sont accessibles en écriture à node
RUN mkdir -p /app/.data /app/.next/cache && chown -R node:node /app/.data /app/.next/cache

USER node

EXPOSE 3000

# Le healthcheck HTTP (/api/health) est assuré par Coolify/Traefik côté hôte
# afin d'éviter de lancer un 2e processus Node (~45 MiB RSS) toutes les 30 s dans 384 MiB sans swap.

CMD ["node", "server.js"]
