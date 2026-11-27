#!/bin/sh
set -eu
if ! command -v ollama >/dev/null 2>&1; then
  echo 'Install Ollama first: https://docs.ollama.com/linux' >&2
  exit 1
fi
export OLLAMA_HOST=127.0.0.1:11434
if ! ollama list >/dev/null 2>&1; then
  echo 'Start Ollama first: sudo systemctl start ollama (or sh scripts/start-ollama.sh in another terminal).' >&2
  exit 1
fi
# This must match MODEL in src/assistant-server.js.
ollama pull llama3.2:3b
echo 'Model ready. Use Test VPS assistant in NutNOAL to check the application connection.'
