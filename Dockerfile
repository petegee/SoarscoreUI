# Multi-stage build for SoarscoreUI — a static SPA that calls the SoarScore2
# API directly, so the final image is just nginx serving the built assets.
# Public VITE_* configuration is baked in at build time (Vite inlines it).
# fly.toml supplies it as [build.args].

FROM node:24-alpine AS build
WORKDIR /src

# Copy package files first for better layer caching on install
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG VITE_API_BASE
ARG VITE_AUTH0_DOMAIN
ARG VITE_AUTH0_CLIENT_ID
ARG VITE_AUTH0_AUDIENCE
RUN npm run build

FROM nginx:1.29-alpine AS final
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist/ /usr/share/nginx/html/

EXPOSE 8080
