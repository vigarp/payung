# Stage 1: Build Nuxt SSR application
FROM node:22-alpine AS builder

WORKDIR /app

ENV NUXT_TELEMETRY_DISABLED=1

COPY package*.json ./
RUN npm ci --ignore-scripts && npm run prepare

COPY . .
RUN npm run build

# Stage 2: Minimal runtime with non-root user
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NITRO_HOST=0.0.0.0
ENV NITRO_PORT=3000
ENV NUXT_DATA_DIR=/app/.data

RUN mkdir -p /app/.data && chown node:node /app/.data

COPY --from=builder --chown=node:node /app/.output /app/.output

USER node

EXPOSE 3000

CMD ["node", ".output/server/index.mjs"]
