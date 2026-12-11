# SPEC — VestPay

## Problem

Payroll operators need to turn a milestone budget into Cardano ADA streams and verify how much each payee can access as the schedule progresses. Payees need to see the vesting terms, including the deadline after which the locker can recover unclaimed funds.

## Users

- **Payroll operator and locker** funds a milestone, checks the scheduled ADA, and can recover the remaining balance after recovery.
- **Beneficiary** verifies the terms and can authorize spending vested funds.

## Functional requirements

1. The system shall create an ADA vesting datum from two payment key hashes, a positive integer lovelace amount, and three ordered POSIX-millisecond timestamps.
2. The system shall split a pool into schedules by percentage while preserving its exact lovelace total and returning schedules in input order.
3. The system shall calculate cumulative vested value at any eligible timestamp. The result is zero through the start, rounded down during the stream and the original total from the end onward.
4. The system shall produce transaction parts for lock, beneficiary claim, and locker recovery. The validator shall protect the required remainder and authorize each spend under the pinned ContractsLibrary rules.
5. The browser shall compose and preview one stream, update its claimable-now estimate and timeline, and display the datum as JSON and the verified preprod script address.
6. The browser shall let users connect a CIP-30 wallet and see its payment address. A user without a wallet shall be able to compose a schedule manually.
7. The docs shall explain the protocol, threat model, local commands, provider keys, and preprod deployment status. The gift-card and Settings regression tests shall continue to pass.

## Non-functional requirements

- Refresh the estimate every second while the tab is active. Preserve bigint precision for all lovelace calculations and represent JSON quantities as decimal strings.
- Serve the interface locally with one development command and zero runtime CDN requests. Keep core controls usable at 320 px and desktop widths, with keyboard access and associated labels.
- Keep provider credentials outside browser code. Display a clear preview state and use wallet access only on user action.

## Out of scope

- Browser transaction submission, indexer-backed balances, hosted deployment, Yaci integration execution, and publishing Git changes.
- External milestone attestation, storage, automated recurring payments and a bulk browser workflow. Percent splits are available through the TypeScript API.
