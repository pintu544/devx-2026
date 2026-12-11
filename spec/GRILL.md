# GRILL — VestPay

## 1. What proves the build works?

A payroll operator enters a preprod beneficiary, amount and dates. The browser shows a live vested amount, timeline and datum. The build and the component tests confirm the same schedule boundaries and the compiled validator's address.

## 2. What is one milestone?

One funded ADA stream with its own start, end and recovery timestamps. Each beneficiary or milestone in a split gets an independent schedule and UTxO.

## 3. Who can spend a payroll UTxO?

The beneficiary's payment key can claim vested value. The locker’s payment key can recover whatever remains strictly after recovery. The library's vesting rules provide both paths.

## 4. How precise are amounts and times?

Amounts are positive integer lovelace. Browser amounts accept up to six ADA decimal places. Times are non-negative, safe-integer POSIX milliseconds in strictly increasing order. The form labels its date inputs UTC.

## 5. How is a pool split?

`composeSchedules(rows)` takes rows carrying the same pool total, an exact decimal percentage and individual schedule terms. Positive percentages must sum to 100%. Floor each share and award leftover lovelace in descending fractional-remainder order, breaking ties by input order. Reject a split that leaves a row with zero lovelace.

## 6. How does the preview account for claims?

It shows cumulative vesting from the original schedule. A transaction builder also needs the live UTxO and chain validity lower bound to determine what can be withdrawn from its remaining balance.

## 7. How does the browser use a wallet?

Discover CIP-30 wallets on demand, let the operator choose, and display the wallet’s payment address. The form also accepts a raw payment key hash. CIP-30's testnet ID alone cannot distinguish preprod from preview.

## 8. Where does the script address come from?

Derive the testnet address via `vestingScriptAddress(0)` and compare it with the local CIP-57 blueprint. The static browser uses the verified value with a source note if the SDK is unavailable as a direct browser import.

## 9. What scope closes this build?

Ship the contract, transaction parts, preview, wallet connection and docs. Preprod submission, provider integration in the browser, milestone oracles, persistent payroll records and the Yaci integration run are outside this build. Verify and commit locally without pushing.
