# Security and privacy

## Privacy model and limits

- Wallet proofs, passwords, recovery phrases, and card details are not sent to the NutNOAL server by normal wallet operations.
- The encrypted wallet is stored under the exact browser origin. Moving to another domain does not move the wallet; save an encrypted backup first.
- A Cashu mint is custodial. The mint holds the bitcoin backing the ecash and can observe mint/melt activity.
- A VPN changes visible network routing; it does not remove cookies, browser fingerprinting, card-network records, provider records, or merchant records.
- Prepaid and virtual cards are not anonymous. Providers, issuers, networks, and merchants may retain identifying and transaction data.
- The optional AI assistant sends the selected topic or custom question to the server-side Ollama model. Do not enter wallet passwords, recovery phrases, Cashu tokens, invoices, card data, or personal information.
- NutNOAL cannot verify a VPN, payment recipient, card acceptance, donation completion, or privacy outcome.

## Wallet recovery

1. Use a fresh browser profile or an origin with no existing NutNOAL wallet.
2. Open **Cashu wallet → Recover**.
3. Enter the original recovery phrase, original mint URL, and the original BIP39 passphrase only if one was used.
4. Create a new local wallet password.
5. Save the new encrypted backup and new wallet phrase while retaining the original recovery secret.
6. Open **Backup → Scan / resume recovery**. Continue scanning as needed; an empty batch does not prove recovery is complete.

Restoration never overwrites an existing wallet. Do not delete the old profile or original recovery material until the recovered balance has been verified.

## Security notes

- Never commit `.env` files, API keys, access tokens, recovery phrases, encrypted backups, or exported wallet files.
- Use HTTPS in deployment; do not serve a real wallet over plaintext HTTP.
- Keep Ollama on loopback or behind an authenticated private bridge.
- The public assistant enforces exact-origin POST requests, JSON/body limits, timeouts, one concurrent inference, and in-memory budgets of 10 requests per client and 30 total per minute per process. Generic forwarded headers are not trusted; on Fly (`TRUST_FLY_CLIENT_IP=1`) the edge-set `Fly-Client-IP` keys per-visitor budgets, otherwise visitors behind a proxy share its bucket. Requests rejected while the assistant is busy do not spend budget, and a client turned away while busy gets the next turn ahead of the previous holder. Without `PUBLIC_ORIGIN` (development) only loopback Host headers are accepted, which blocks DNS rebinding. These controls are not authentication or distributed quotas. Add perimeter controls/shared limits before scaling to multiple machines.
- HTTP responses include CSP (with the generated import-map hash), anti-framing, no-referrer, nosniff, restricted Permissions-Policy, and production HSTS. Production startup requires an exact HTTPS `PUBLIC_ORIGIN`.
- The public payment-check proxy is disabled. The optional local companion remains separate; its detection is not proof of checkout support.
- Server-only assistant and transport modules are excluded from the public build. Remote model access requires HTTPS and a server-side token, never browser credentials.
- This checkout should be a normal Git worktree with its metadata in `.git/`. Do not commit Git-internal files such as `HEAD`, `objects/`, `hooks/`, `config`, or `packed-refs` as project files.

Dependency lifecycle scripts are disabled in `.npmrc`; exact versions and lockfile integrity are checked by the supply-chain policy.

## Tests and verification boundaries

The suite covers encrypted storage, quote validation and races, operation serialization, pending-payment recovery, backup import, recovery scanning, wallet popover secret clearing, card handoffs, assistant validation, URL safety, and supply-chain policy.

Passing tests are not the same as an independent audit or a real-value payment test. Fake-mint and mocked-browser tests must not be represented as proof of production funds safety.

The misplaced root Git metadata was removed from the current index and preserved outside the repository. The active `.git/` is unchanged; older commits still contain that historical metadata. No history rewrite was performed. Checkout files have group/other write permission removed. Pattern scans found no live secrets, but cannot guarantee absence of every possible secret. Docker image and live remote-Ollama deployment require separate verification.

## Reporting an issue

Do not post recovery phrases, wallet backups, passwords, or tokens in public issues. Arrange a private reporting channel with the repository owner before sharing sensitive details; no dedicated security contact or response-time commitment is currently published.

For server configuration, see [Fly deployment](DEPLOY-FLY.md) and [Ollama setup](OLLAMA-SETUP.md).
