# Deploy NutNOAL to Fly.io

The default image runs **NutNOAL + Ollama on one machine**.

## First deployment

1. Install Fly CLI and run `fly auth login`.
2. Copy `fly.toml.example` to `fly.toml` (gitignored) and set the app name, region and exact HTTPS `PUBLIC_ORIGIN`.
3. Check `fly volumes list`. If needed, create the model volume in the same region:
   `fly volumes create ollama_models --region <your-region> --size 10`.
4. Run `fly deploy --ha=false`, then `fly status` and `fly logs`.

For a new Fly app, create it first and update both the app name and public origin.
Updates use `fly deploy`; Git pushes do not deploy automatically.

## Runtime

- 2 shared CPUs, 4 GB RAM (the shared-CPU maximum of 2 GB per CPU), persistent 10 GB model volume.
- Always on by default; compute costs continue while idle.
- Node serves HTTPS through Fly on internal port 8080; Ollama stays on loopback.
- Startup downloads the model if missing. `/healthz` checks the web app, not model readiness.
- Use **Test VPS assistant** after model initialization. See [Ollama setup](OLLAMA-SETUP.md).
- One machine/volume has no redundancy; deployment or host failure can interrupt service.

The startup entrypoint prepares the volume directory as root, then drops privileges.
The supervisor handles service failure and termination. Do not add separate Fly
process groups for Node and Ollama: they would run on different machines.

## Local container check

```sh
docker build -t nutnoal .
docker run --rm -e PUBLIC_ORIGIN=https://localhost -p 127.0.0.1:8080:8080 -v nutnoal-models:/data nutnoal
```

This downloads model weights and requires sufficient RAM/disk. Check
`http://127.0.0.1:8080/healthz`; browser assistant requests need a matching HTTPS
origin in production. A real Docker build and live Fly deployment remain unverified.

## Wallet and security

Wallets stay in browser storage, not on the model volume. Save an encrypted backup
before changing domains. See [security notes](SECURITY.md). API limits are per
process; use shared/perimeter controls before scaling to multiple machines.

References: [Fly volumes](https://docs.fly.io/volumes/overview),
[Fly configuration](https://docs.fly.io/reference/configuration/),
[Ollama CPU support](https://docs.ollama.com/docker).
