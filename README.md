# NutNOAL — Nut Not on a List

A privacy-oriented donation flow with a browser-based Cashu wallet and an optional Ollama assistant.

- Send and receive Cashu, fund with Lightning, and use mint-supported Bitcoin payments.
- Buy a prepaid/virtual card, then continue to donation checkout.
- Keep an encrypted wallet locally, with backup and recovery tools.

## Why "Not on a List"

Giving to a cause can put your name on a list. Card payments, bank transfers and donation platforms record who paid. Those records can be kept, shared, sold, leaked or handed over on request, which can tie you to causes you would rather keep private.

NutNOAL is built to keep that link weak. Fund with ecash, pay with a prepaid card, and the donation is harder to trace back to you. More privacy at each step means less chance your name ends up on someone's list. Hence: Nut Not on a List.

It reduces exposure; it can't promise to remove it. The mint, card provider, card network and recipient can each still keep records.

> **Work in progress:** NutNOAL is experimental and has not been independently security-audited. Use test funds or small amounts you can afford to lose, keep wallet backups, and review the [security and privacy notes](SECURITY.md).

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

[MIT License](LICENSE.md). Third-party components retain their own licenses and copyright notices.
