FROM node:24.18.0-bookworm-slim AS build
WORKDIR /app
RUN npm install --global pnpm@10.28.2 --ignore-scripts
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY index.html ./
COPY public ./public
COPY src ./src
COPY scripts ./scripts
COPY companion ./companion
RUN pnpm run security:policy && pnpm run build

FROM node:24.18.0-bookworm-slim AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
WORKDIR /app
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
COPY --chown=node:node scripts/serve.js ./scripts/serve.js
COPY --chown=node:node src/assistant-server.js src/knowledge.js ./src/
COPY --chown=node:node companion/nutnoal-companion.mjs ./companion/
USER node
EXPOSE 8080
CMD ["node", "scripts/serve.js"]
