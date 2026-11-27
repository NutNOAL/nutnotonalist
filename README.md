# NutNOAL — Nut Not on a List

A privacy-oriented donation flow with a browser-based Cashu wallet and an optional Ollama assistant.

- Send and receive Cashu, fund with Lightning, and use mint-supported Bitcoin payments.
- Buy a prepaid/virtual card, then continue to donation checkout.
- Keep an encrypted wallet locally, with backup and recovery tools.

> Prototype: use small amounts. Cashu mints are custodial; VPNs and prepaid cards do not guarantee anonymity. See [security and privacy](SECURITY.md).

## Run locally

Requires Node.js 24 and Corepack; pnpm 10.28.2 is pinned.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

Open http://127.0.0.1:5173.

## Deploy

Follow the [Fly.io deployment guide](DEPLOY-FLY.md). Configure the app name and exact HTTPS `PUBLIC_ORIGIN` before deploying.

The Fly image runs NutNOAL and Ollama together, with persistent model storage. See [Ollama setup](OLLAMA-SETUP.md) for first-start details and resource requirements.

## Check changes

```sh
corepack pnpm test
corepack pnpm run build
corepack pnpm run security:policy
corepack pnpm audit --prod
```

## Wallet recovery

Save an encrypted backup before changing domains or clearing browser storage. For phrase recovery, use **Cashu wallet → Recover**, then **Backup → Scan / resume recovery**. Keep the original wallet and recovery material until the balance is verified. [Full recovery instructions](SECURITY.md#wallet-recovery).

## License

No license has been declared; all rights are reserved by the repository owner.
