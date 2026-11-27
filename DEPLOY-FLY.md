# Deploy NutNOAL to Fly.io

Run from this repository after installing and signing into the Fly CLI:

```sh
fly auth login
fly launch --no-deploy
fly deploy --ha=false
fly status
fly open
```

Keep the supplied Dockerfile and fly.toml settings. During launch choose your
organization, region and a globally unique app name (NutNOAL may be taken).
No database or volume is required for the web app. The configuration starts a
small web machine and allows it to stop when idle; first requests can be slower.
`--ha=false` avoids creating a redundant second machine on the first deployment.
Subsequent updates: pull the intended Git commit and run `fly deploy`.
GitHub pushes alone do not deploy until a deployment workflow is configured.

## What is included

Multi-stage build, frozen pnpm lockfile, disabled dependency install scripts,
non-root runtime, `npm start`, configurable HOST/PORT and `/healthz`.
Fly handles public HTTPS and forwards to `0.0.0.0:8080`.
Only `dist/` is served; repository files and environment variables are not public.

## Ollama is separate

This image does **not** install Ollama or model weights. The assistant currently
expects `llama3.2:3b` at `127.0.0.1:11434`; on Fly that means the Fly machine,
not your existing VPS. The web app can deploy, but the assistant will report
unavailable until a separate secure assistant connection is implemented.
The 256 MB machine is for the web app only, not model inference.
Do not expose the raw Ollama port publicly. A VPS connection needs an
authenticated HTTPS bridge and server-side credentials, or private networking.
Do not put credentials in this repository or frontend build.

## Wallet origin

Existing browser wallets do not move automatically to a new domain. Save the
encrypted backup before changing origins; use the app's restore process on the
new HTTPS origin. Do not clear the old browser storage until recovery is verified.

## Local container check

```sh
docker build -t nutnoal .
docker run --rm -p 127.0.0.1:8080:8080 nutnoal
# In another terminal:
curl --fail http://127.0.0.1:8080/healthz
```

Reference: https://fly.io/docs/reference/configuration/
