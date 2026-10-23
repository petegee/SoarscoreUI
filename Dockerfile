# Multi-stage build for SoarscoreUI — a static SPA that calls the SoarScore2
# API directly, so the final image is just nginx serving the built assets.
# Public VITE_* configuration is baked in at build time (Vite inlines it).
# fly.toml supplies it as [build.args]. VITE_API_BASE and VITE_AUTH0_DOMAIN
# also feed nginx's Content-Security-Policy (connect-src), so the bundle and
# the policy always name the same origins.
#
# Base images are pinned by multi-arch index digest; the tag says which line
# to follow when bumping.

FROM node:24-alpine@sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53 AS build
WORKDIR /src

# Copy package files first for better layer caching on install
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG VITE_API_BASE
ARG VITE_AUTH0_DOMAIN
ARG VITE_AUTH0_CLIENT_ID
ARG VITE_AUTH0_AUDIENCE
# The commit being built, for the build id (scripts/build-id.mjs). .git isn't
# in the build context, so CI passes it: `--build-arg BUILD_SHA=<sha>`. Unset,
# the build id says "dev".
ARG BUILD_SHA
RUN npm run build
RUN node scripts/render-nginx-conf.mjs nginx.conf /src/default.conf

# nginx as uid 101, listening on 8080, with its pid and temp files in /tmp.
FROM nginxinc/nginx-unprivileged:1.29-alpine@sha256:0c79d56aee561a1d81c63f00eee5fb5fe29279560cdc55e91425133104c7fbe6 AS final
COPY --from=build /src/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist/ /usr/share/nginx/html/
RUN nginx -t

EXPOSE 8080
