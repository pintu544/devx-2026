# DESIGN — VestPay

## Architecture

- Aiken produces the CIP-57 blueprint via the root build. The `linear_vesting` spend handler resolves its own output for `Claim`, delegates both redeemers to the pinned predicates and rejects unsupported purposes.
- The MeshJS API creates ADA schedules and wraps the pinned transaction-part builders. A present local vesting blueprint provides a script identity check against the SDK. A missing blueprint leaves the SDK's pinned contract available for standalone use.
- The browser serves plain HTML, CSS and JavaScript from `frontend/`. It uses CIP-30 for read-only wallet access and renders a local-time-independent UTC schedule preview. The browser date value converts explicitly to POSIX milliseconds. The static script address and the browser math have parity checks against the library.

## Data model

Each stream starts as an inline `VestingDatum` with the beneficiary and locker credentials, an ADA asset entry with empty policy and name, the original lovelace total, and millisecond start, end and recovery times. A partial claim retains the datum and full address on the continuing UTxO. There is no mutable claimed counter. The current UTxO balance supplies the information needed to determine an incremental withdrawal.

## API contracts

| Entry point | Input and result |
|---|---|
| `createSchedule(input)` | Payment key hashes, `totalLovelace`, `startMs`, `endMs`, `recoveryMs` → `VestingDatum` |
| `claimableAt(datum, nowMs)` | ADA datum and POSIX milliseconds → cumulative vested lovelace as `bigint` |
| `composeSchedules(rows)` | Schedule inputs sharing one pool total plus a decimal `percent` per row → datum array |
| `buildLockParts`, `buildClaimParts`, `buildCancelParts` | SDK parameter objects → MeshJS transaction parts. Recovery requires `validFrom > recoveryTime`. |

## Interface

Dark payroll workspace with a schedule form beside the claimable preview, then the datum and script address below. Use system fonts, a clear primary total, explicit timeline dates and native controls. Stack the sections on small screens. Keep wallet controls in the header and provider requirements next to the preview. Sablier’s stream form uses recipient, amount and dates. Superfluid’s scheduler makes the date window and total visible together. VestPay follows those patterns with ADA and UTC labels. [Sablier stream form](https://docs.sablier.com/support/faq), [Superfluid scheduling](https://superfluid.org/post/Automate-Web3-Payments-With-Scheduled-Money-Streams)

## Risks and verification

1. The SDK ships its own script. Compare against the local compiled blueprint in the build verification before reporting or hardcoding the preprod address.
2. The SDK accepts cancellation at equality. VestPay rejects equality before building. Aiken and Vitest cover schedule boundaries and floor behavior.
3. An address can carry a staking hash, a script hash, or the wrong network. Use the validated CIP-19 payment credential, reject unsupported credentials, and distinguish testnet network ID from verified preprod connectivity.
