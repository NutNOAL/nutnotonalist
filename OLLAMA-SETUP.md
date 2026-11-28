# Ollama on Fly

NutNOAL and Ollama now run in **one Fly machine**. No separate VPS, bridge token,
or public Ollama port is needed.

## Deploy

From this repository, after signing into Fly:

```sh
fly volumes create ollama_models --region <your-region> --size 10
fly deploy --ha=false
fly logs
```

Create the volume only if one named `ollama_models` does not already exist in the
app's region. Check with `fly volumes list` first. Verify the app name and
`PUBLIC_ORIGIN` in `fly.toml` (copied from `fly.toml.example`). See [deployment guide](DEPLOY-FLY.md).

## What happens

- The image starts Node and Ollama together; both services run as the unprivileged `node` user.
- Ollama listens only on `127.0.0.1:11434`. Only the web app is exposed.
- Startup downloads `llama3.2:3b` if missing, keeping it in `/data/models` on the volume.
- The web app stays available during download. Use **Test VPS assistant** once logs say **Assistant model ready**.
- Failed downloads retry. If either service exits, the supervisor stops the other and exits nonzero.

The starting configuration is **2 shared CPUs, 4 GB RAM, 10 GB storage** (Fly allows at most 2 GB per shared CPU).
It stays running to avoid interrupted initial downloads and cold starts, so compute
charges continue while idle. CPU answers can be slow; measure before downsizing.

## Troubleshooting

- **Unavailable:** check `fly logs`; the initial model download may still be running.
- **Out of memory:** increase RAM or investigate model/context usage.
- **Lost models:** verify the volume is mounted at `/data`; do not delete it during redeployment.
- **Slow answers:** shared CPU inference may exceed the app's timeout; benchmark before public use.

Optional separate-VPS configuration files remain in `deploy/`, but are not used
by the default image. No model, Fly machine, or volume has been provisioned locally.
