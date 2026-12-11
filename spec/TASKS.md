# TASKS — VestPay

## Slice 1 — Compose and preview a single stream

- [x] Add the Aiken wrapper and schedule-math tests. The compiled script bytes and address match MeshJS.
- [x] Add the TypeScript schedule composer and cumulative vesting estimate. Boundary, precision and invalid schedule tests pass.
- [x] Build the static schedule form, live preview, datum JSON and address display. Desktop and 320 px Chromium checks cover invalid and valid entries, time boundaries and zero external requests.
- [x] Run fresh adversarial QA. Apply matching coin bounds in the browser and TypeScript, and document the browser's minute precision.

## Slice 2 — Wallet and transaction-part handoff

- [x] Add exact percentage allocation and SDK-backed lock, claim and cancel builders. Tests cover conservation, deterministic remainders, invalid inputs, and cancellation before, at and after recovery.
- [x] Add CIP-30 wallet selection and address display. Chromium fixtures cover connection, refusal, mainnet and testnet identification, invalid wallet addresses and absence of a wallet.
- [x] Verify `just build`, `just test-on-chain`, and `just -f off-chain/Justfile test`. Build complete. Aiken reported `Summary 10 checks, 0 errors, 0 warnings`. Vitest reported `Tests 38 passed | 1 skipped (39)`. Yaci integration was skipped as requested.
- [x] Finish `spec/vestpay.md`, README and the blank-key `.env.example`. Run fresh adversarial QA and reject malformed credentials at the lock boundary. Leave changes uncommitted for the parent.
