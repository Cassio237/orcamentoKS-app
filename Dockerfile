# syntax=docker/dockerfile:1
# Uma imagem que roda em qualquer lugar com Docker (AWS ECS, VPS, Railway, Fly.io, Render...).
# Por padrão serve a API e o site juntos; com WEB_DIST="" serve só a API.

FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app

# ---------- Build ----------
FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile
COPY . .
RUN pnpm build
RUN pnpm --filter @orcamentoks/api deploy --legacy --prod /out

# ---------- Execução ----------
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3333 \
    WEB_DIST=/app/web \
    ARMAZENAMENTO_DIR=/app/armazenamento
COPY --from=build --chown=node:node /out/package.json ./
COPY --from=build --chown=node:node /out/node_modules ./node_modules
COPY --from=build --chown=node:node /app/apps/api/dist ./dist
COPY --from=build --chown=node:node /app/apps/api/drizzle ./drizzle
COPY --from=build --chown=node:node /app/apps/web/dist ./web
RUN mkdir -p /app/armazenamento && chown node:node /app/armazenamento
# Só necessário com ARMAZENAMENTO=local: monte um volume aqui para não perder as logos
VOLUME ["/app/armazenamento"]
USER node
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:${PORT}/api/health || exit 1
CMD ["node", "dist/server.js"]
