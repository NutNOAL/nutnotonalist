# NutNOAL — Nut Not on a List

NutNOAL is a privacy-oriented donation flow with a browser-based Cashu wallet. It helps a donor inspect privacy tradeoffs, choose a payment route, fund or unlock a Cashu wallet, and complete a donation without sending wallet secrets to the application server.

> **Prototype warning:** use test funds or small amounts. NutNOAL has automated safety tests, but it has not been independently audited and the repository does not claim production wallet security or anonymity.

## What it includes

- Cashu wallet encrypted in browser storage
- Lightning funding and payments
- Cashu token receive flow
- Bitcoin on-chain deposit and mint-supported on-chain send
- Encrypted backup, BIP39 recovery, and resumable recovery scanning
- Card-purchase handoff that keeps provider payment, card receipt, and donation receipt separate
- Optional VPS-hosted Ollama assistant for Cashu/privacy education
- Light and dark themes, responsive wallet popover, and installable PWA metadata

## Privacy model and limits

- Wallet proofs, passwords, recovery phrases, and card details are not sent to the NutNOAL server by normal wallet operations.
- The encrypted wallet is stored under the exact browser origin. Moving to another domain does not move the wallet; save an encrypted backup first.
- A Cashu mint is custodial. The mint holds the bitcoin backing the ecash and can observe mint/melt activity.
- A VPN changes visible network routing; it does not remove cookies, browser fingerprinting, card-network records, provider records, or merchant records.
- Prepaid and virtual cards are not anonymous. Providers, issuers, networks, and merchants may retain identifying and transaction data.
- The optional AI assistant sends the selected topic or custom question to the server-side Ollama model. Do not enter wallet passwords, recovery phrases, Cashu tokens, invoices, card data, or personal information.
- NutNOAL cannot verify a VPN, payment recipient, card acceptance, donation completion, or privacy outcome.

## Architecture

```text
Browser
  ├─ static NutNOAL application
  ├─ encrypted wallet in origin-scoped storage
  └─ direct connections to the selected Cashu mint

Node server
  ├─ serves only the built dist/ artifact
  ├─ exposes /healthz
  └─ bridges bounded educational requests to local Ollama or an authenticated HTTPS bridge

Ollama (optional)
  └─ listens on 127.0.0.1:11434 on the same host as Node
```

The Fly image contains the web application only. It does **not** contain Ollama or model weights. A Fly deployment cannot reach Ollama on a separate VPS through `127.0.0.1`; that requires a private authenticated bridge or private network. Never expose Ollama's raw port publicly.

## Requirements

- Node.js 24
- Corepack
- pnpm 10.28.2 (pinned by `packageManager`)
- Optional: Ollama with `llama3.2:3b`

## Local development

```sh
corepack enable
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

The development server binds to loopback by default. Open `http://127.0.0.1:5173`.

Useful commands:

```sh
corepack pnpm test
corepack pnpm run build
corepack pnpm run security:policy
corepack pnpm audit --prod
```

Dependency lifecycle scripts are disabled in `.npmrc`; dependencies are exactly pinned and checked against lockfile integrity metadata.

## Wallet recovery

1. Use a fresh browser profile or an origin with no existing NutNOAL wallet.
2. Open **Cashu wallet → Recover**.
3. Enter the original recovery phrase, original mint URL, and the original BIP39 passphrase only if one was used.
4. Create a new local wallet password.
5. Save the new encrypted backup and new wallet phrase while retaining the original recovery secret.
6. Open **Backup → Scan / resume recovery**. Continue scanning as needed; an empty batch does not prove recovery is complete.

Restoration never overwrites an existing wallet. Do not delete the old profile or original recovery material until the recovered balance has been verified.

## Optional Ollama assistant

For a Node server running on the same VPS as Ollama, follow [OLLAMA-SETUP.md](OLLAMA-SETUP.md). The default bridge expects Ollama at `127.0.0.1:11434` and model `llama3.2:3b`.

The assistant is educational only and has no wallet or payment controls.

## Fly.io deployment

The included `Dockerfile` builds the static application and runs the Node server as an unprivileged user. `fly.toml` terminates HTTPS at Fly, forces HTTPS, checks `/healthz`, and allows the web machine to stop when idle.

```sh
corepack pnpm test
corepack pnpm run build
fly deploy --ha=false
fly status
```

Read [DEPLOY-FLY.md](DEPLOY-FLY.md) before deployment. Confirm the `app` name and region in `fly.toml`. The current Fly configuration is sized for the web app, not local model inference.

## Security notes

- Never commit `.env` files, API keys, access tokens, recovery phrases, encrypted backups, or exported wallet files.
- Use HTTPS in deployment; do not serve a real wallet over plaintext HTTP.
- Keep Ollama on loopback or behind an authenticated private bridge.
- The public assistant enforces exact-origin POST requests, JSON/body limits, timeouts, one concurrent inference, and in-memory budgets of 10 requests per client and 30 total per minute per process. Forwarded client headers are deliberately not trusted; visitors behind a proxy share its bucket. These controls are not authentication or distributed quotas. Add perimeter controls/shared limits before scaling to multiple machines.
- HTTP responses include CSP (with the generated import-map hash), anti-framing, no-referrer, nosniff, restricted Permissions-Policy, and production HSTS. Production startup requires an exact HTTPS `PUBLIC_ORIGIN`.
- The public payment-check proxy is disabled. The optional local companion remains separate; its detection is not proof of checkout support.
- Server-only assistant and transport modules are excluded from the public build. Remote model access requires HTTPS and a server-side token, never browser credentials.
- This checkout should be a normal Git worktree with its metadata in `.git/`. Do not commit Git-internal files such as `HEAD`, `objects/`, `hooks/`, `config`, or `packed-refs` as project files.

## Tests and verification boundaries

The suite covers encrypted storage, quote validation and races, operation serialization, pending-payment recovery, backup import, recovery scanning, wallet popover secret clearing, card handoffs, assistant validation, URL safety, and supply-chain policy.

Passing tests are not the same as an independent audit or a real-value payment test. Fake-mint and mocked-browser tests must not be represented as proof of production funds safety.

The misplaced root Git metadata was removed from the current index and preserved outside the repository. The active `.git/` is unchanged; older commits still contain that historical metadata. No history rewrite was performed. Checkout files have group/other write permission removed. Pattern scans found no live secrets, but cannot guarantee absence of every possible secret. Docker image and live remote-Ollama deployment require separate verification.

## Repository layout

- `src/` — wallet, UI, recovery, assistant, and safety logic
- `public/` — icons, PWA manifest, and service worker
- `scripts/` — build, server, security policy, and integration scripts
- `tests/` — automated regression and security tests
- `companion/` — optional loopback public-page checker
- `deploy/` — Ollama service configuration
- `Dockerfile`, `fly.toml` — Fly deployment

## License

No license has been declared. Unless a license is added, all rights are reserved by the repository owner.
# nutnoalist
