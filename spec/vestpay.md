# VestPay protocol

VestPay composes milestone payroll as independent ADA streams. Each funded UTxO releases a share of its original amount over one time window.

## Actors and asset

- **Locker** creates and funds the stream. Its payment key authorizes recovery after the beneficiary's grace period.
- **Beneficiary** authorizes a claim against the stream. It can claim the entire remaining UTxO after full vesting, as long as the UTxO is still available.
- **Transaction builder** reads live inputs, chooses the payer, change address, and validity interval, and obtains the required authorization.

The composer supports ADA. It records lovelace as a positive integer within the ledger's unsigned 64-bit output range. Each percentage allocation produces its own schedule and lock output. Split rows share a pool total and percentages sum to exactly 100%. Fractions are floored and remaining lovelace goes to the largest fractional shares, with ties settled by input order.

## Datum and redeemers

| Datum field | Meaning |
|---|---|
| `beneficiary` | Beneficiary payment key credential |
| `locker` | Recovery payment key credential |
| `vesting` | One asset with empty policy ID and asset name and the original lovelace total |
| `startTime`, `endTime`, `recoveryTime` | Strictly increasing POSIX milliseconds |

The inline `VestingDatum` is accompanied by a `Claim` or `Cancel` redeemer on spend. The original amount remains in the datum through a partial claim. Vested lovelace is zero through start, the original total from end onward, and otherwise `floor(total × (now − start) / (end − start))`.

## Lifecycle

1. **Lock.** The locker funds the script output with the inline datum and its scheduled ADA, subject to the ledger's minimum ADA requirement. Creation is a payment and does not execute the spending validator.
2. **Claim.** The beneficiary authorizes spending. The validator calculates the required remainder using the transaction's finite validity lower bound. Before end, continuations preserve the full script address, inline datum and required value. From end onward, the beneficiary may spend the entire remaining output without a continuation. A browser estimate is cumulative, so a previous claim can reduce the next withdrawal.
3. **Cancel.** The locker can recover the current remainder when the validity range lies entirely after recovery. The beneficiary retains claim authority until another transaction spends the same UTxO. The ledger resolves competing spends by consuming the input once.

## Threat model

| Risk | Enforced protection or operational boundary |
|---|---|
| Unauthorized claim or recovery | ContractsLibrary checks the required credential and checks the timing of recovery. |
| Double satisfaction or merging identical active streams | Before end, the validator counts matching inputs and requires at least as many separate continuations, each independently holding the required remainder. |
| Schedule mutation or stake credential substitution | Each required continuation retains the same full address and identical inline datum. |
| Unprotected surplus | The schedule protects only its computed remainder. Excess ADA or unlisted assets on the spent input may leave in a claim. Minimum ADA can make actual withdrawal differ from the preview. |
| Malformed or short-funded lock | A payment to the script runs no validator. Validate the datum and value before funding. Invalid time ordering can block recovery or claim, and a shortfall can prevent early claims. Treat externally created outputs as untrusted. |
| Wrong address, time, or change destination | Verify submitted credentials, the actual spent UTxO and its inline datum, the network, and transaction change. MeshJS sends the claimed or recovered value to the payer's change address. Use the intended recipient's wallet or set an appropriate change address. The browser clock is an estimate and the ledger checks transaction validity. |

VestPay relies on the pinned pre-release ContractsLibrary validator. The static frontend accepts dates to the minute in UTC. It previews the schedule and reads a CIP-30 wallet payment address when requested. CIP-30's network ID alone cannot distinguish preprod from preview. Preprod transaction assembly and submission require a configured provider, a payer and the necessary signing keys.
