FROM node:22-bookworm-slim
WORKDIR /app
RUN chown node:node /app
USER node

COPY --chown=node:node package.json package-lock.json tsconfig.base.json ./
COPY --chown=node:node packages/shared/package.json packages/shared/package.json
COPY --chown=node:node apps/api/package.json apps/api/package.json
COPY --chown=node:node apps/web/package.json apps/web/package.json
RUN npm ci --no-audit --no-fund

COPY --chown=node:node packages/shared packages/shared
COPY --chown=node:node apps/api apps/api
COPY --chown=node:node apps/web apps/web
RUN npm run build

EXPOSE 3001 5173
