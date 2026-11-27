# NutNOAL Ollama setup

These files start Ollama on a Linux VPS. They do not install it into the Fly
web image or connect a Fly machine to a remote VPS automatically.

## On the VPS

1. Install Ollama using https://docs.ollama.com/linux . If already installed,
   skip installation; do not start a duplicate server.
2. Keep its API on loopback. For the official systemd installation:

```sh
sudo mkdir -p /etc/systemd/system/ollama.service.d
sudo cp deploy/ollama-local.conf /etc/systemd/system/ollama.service.d/nutnoal.conf
sudo systemctl daemon-reload
sudo systemctl enable --now ollama
sudo systemctl restart ollama
sh scripts/setup-ollama.sh
```

Run these from the repository root. The setup script downloads `llama3.2:3b`,
the exact model the app expects. It may take several minutes and disk space.

Without systemd, run `sh scripts/start-ollama.sh` in one terminal and
`sh scripts/setup-ollama.sh` in another. The foreground server stops when its
terminal closes; systemd is preferred for persistence.

## Check it

```sh
OLLAMA_HOST=127.0.0.1:11434 ollama list
curl --fail http://127.0.0.1:11434/api/tags
```

If NutNOAL's Node server runs directly on this same VPS, the existing assistant
bridge connects to it without code changes. Use **Test VPS assistant** in the app.
A Docker container has its own loopback; host Ollama is not automatically reachable.

## When NutNOAL is on Fly.io

The current Fly configuration runs only the web app. Its `127.0.0.1` is not this
VPS. A separate authenticated HTTPS assistant bridge or private network connection
is still required, along with an application-side connection change. Do not open
port 11434 publicly as a shortcut. No credentials belong in browser code or Git.

These setup files are supplied but have not been run on your behalf. They do not
change your Fly machine size or install/download any model during web deployment.
