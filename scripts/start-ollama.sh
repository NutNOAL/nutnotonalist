#!/bin/sh
set -eu
if ! command -v ollama >/dev/null 2>&1; then
  echo 'Install Ollama first: https://docs.ollama.com/linux' >&2
  exit 1
fi
# Keep the model API private on this machine. Do not bind to a public interface.
export OLLAMA_HOST=127.0.0.1:11434
exec ollama serve
