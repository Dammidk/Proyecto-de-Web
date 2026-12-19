# Una sola imagen: la API sirve también la web compilada.
FROM node:24-alpine AS web
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY nucleo/package.json nucleo/
COPY servidor/package.json servidor/
COPY web/package.json web/
RUN npm ci -w nucleo -w web --no-audit --no-fund
COPY nucleo nucleo
COPY web web
RUN npm run construir

FROM node:24-alpine AS dependencias
WORKDIR /app
COPY package.json package-lock.json ./
COPY nucleo/package.json nucleo/
COPY servidor/package.json servidor/
COPY web/package.json web/
RUN npm ci -w nucleo -w servidor --omit=dev --no-audit --no-fund

FROM node:24-alpine
ENV NODE_ENV=production CARPETA_WEB=/app/web/dist PUERTO=4100
WORKDIR /app
COPY --from=dependencias /app ./
COPY nucleo/src nucleo/src
COPY servidor/src servidor/src
COPY servidor/migraciones servidor/migraciones
COPY --from=web /app/web/dist web/dist
USER node
EXPOSE 4100
HEALTHCHECK --interval=15s --timeout=4s --start-period=20s --retries=4 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PUERTO}/api/salud`).then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "servidor/src/principal.ts"]
