# syntax=docker/dockerfile:1
# Doseday web image: the Vite build served by nginx, which also proxies /api to the API container
# so the session cookie stays same-origin. Build from the repository root:
#   docker build -f apps/web/Dockerfile -t doseday-web .

FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace apps/web --ignore-scripts
COPY apps/web apps/web
RUN npm run build --workspace apps/web

FROM nginx:1.29-alpine AS runtime
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
