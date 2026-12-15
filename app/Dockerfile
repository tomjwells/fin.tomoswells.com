# syntax=docker/dockerfile:1
# Next.js frontend for fin.tomoswells.com (self-hosted; build context = app/).
#
# API_URL is baked into the /api/* rewrite at build time (next.config.js), so pass
# the FastAPI address as a build arg. It is only called at run time.
# APP_URL, API_URL, TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID must be set at run time
# (src/env.ts validates them when the server starts).

FROM oven/bun:1.3.10-slim AS deps
WORKDIR /app
COPY package.json bun.lockb ./
RUN bun install --frozen-lockfile

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG API_URL=http://127.0.0.1:8000
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1
# APP_URL and the two TELEGRAM_* values only have to pass validation during the build;
# the real values come from the runtime environment.
RUN API_URL=$API_URL \
    APP_URL=http://127.0.0.1:3000 \
    TELEGRAM_BOT_TOKEN=build-placeholder \
    TELEGRAM_CHAT_ID=build-placeholder \
    node node_modules/next/dist/bin/next build

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
