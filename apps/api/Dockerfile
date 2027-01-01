# syntax=docker/dockerfile:1
# Doseday API image. Build from the repository root:
#   docker build -f apps/api/Dockerfile -t doseday-api .

FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# The Prisma schema must be present for the postinstall `prisma generate`.
COPY apps/api/prisma apps/api/prisma
COPY apps/api/prisma.config.ts apps/api/
RUN npm ci --workspace apps/api
COPY apps/api apps/api
RUN npm run build --workspace apps/api

FROM node:26-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# The generated Prisma Client is compiled into dist/, so install scripts are not needed here.
RUN npm ci --omit=dev --ignore-scripts --workspace apps/api && npm cache clean --force
COPY --from=build /app/apps/api/dist apps/api/dist
COPY apps/api/prisma/migrations apps/api/prisma/migrations
COPY apps/api/docker-entrypoint.sh apps/api/
WORKDIR /app/apps/api
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
ENTRYPOINT ["sh", "docker-entrypoint.sh"]
