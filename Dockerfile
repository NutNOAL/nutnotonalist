FROM node:24.18.0-bookworm-slim AS build
WORKDIR /app
RUN npm install --global pnpm@10.28.2 --ignore-scripts
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY index.html ./
COPY public ./public
COPY src ./src
COPY scripts ./scripts
RUN pnpm run security:policy && pnpm run build

FROM ollama/ollama:0.40.18@sha256:1cabd20e1762a7a8444bf4a7110b346d923cd77ab6c97c984434140638c913ec AS ollama

FROM ollama AS runtime
# Retain Ollama's native runtime libraries; Node needs only its executable.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates tini gosu libstdc++6 && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 node && useradd --uid 10001 --gid node --create-home node
COPY --from=build /usr/local/bin/node /usr/local/bin/node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
ENV HOME=/home/node
ENV OLLAMA_HOST=127.0.0.1:11434 OLLAMA_MODELS=/data/models OLLAMA_NUM_PARALLEL=1 OLLAMA_MAX_LOADED_MODELS=1 OLLAMA_CONTEXT_LENGTH=4096 OLLAMA_NO_CLOUD=1
WORKDIR /app
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
COPY --chown=node:node scripts/serve.js scripts/start-server.js ./scripts/
COPY --chown=node:node scripts/start-combined.js scripts/container-entrypoint.sh ./scripts/
COPY --chown=node:node src/assistant-server.js src/knowledge.js src/http-server.js src/server-security.js src/ollama-transport.js ./src/
EXPOSE 8080
ENTRYPOINT ["/usr/bin/tini", "--", "/bin/sh", "/app/scripts/container-entrypoint.sh"]
CMD ["node", "scripts/start-combined.js"]
