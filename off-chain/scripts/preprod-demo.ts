// Preprod proof: lock 2 tADA in linear vesting, then claim the vested part.
// Provider: Demeter Blockfrost port if DEMETER_API_KEY is set, else key-free
// Koios preprod (https://preprod.koios.rest). Wallet: MNEMONIC env, or
// WALLET_FILE whose first line is an xprv root key. No keys are committed.
import { readFileSync } from "node:fs";
import {
  BlockfrostProvider,
  KoiosProvider,
  MeshWallet,
  TxBuilder,
  resolvePaymentKeyHash,
} from "@meshsdk/core";
import { vestingScriptAddress } from "@contracts-library/meshjs";
import { buildClaimParts, buildLockParts, createSchedule } from "../src/vestpay.js";

const provider = process.env.DEMETER_API_KEY
  ? new BlockfrostProvider(
      `https://${process.env.DEMETER_API_KEY}.cardano-preprod.blockfrost-m1.dmtr.host/api/v0`,
    )
  : new KoiosProvider("preprod");

const key = process.env.MNEMONIC
  ? { type: "mnemonic" as const, words: process.env.MNEMONIC.trim().split(/\s+/) }
  : {
      type: "root" as const,
      bech32: readFileSync(process.env.WALLET_FILE ?? "", "utf8").trim().split(/\s+/)[0],
    };

const wallet = new MeshWallet({ networkId: 0, fetcher: provider, submitter: provider, key });
await wallet.init();
const address = await wallet.getChangeAddress();
console.log("wallet", address);
console.log("script", vestingScriptAddress(0));
const utxos = await wallet.getUtxos();
console.log("utxos", utxos.map((u) => u.output.amount));
if (!utxos.length) throw new Error("wallet not funded on preprod");

const hash = resolvePaymentKeyHash(address);
const now = Date.now();
const datum = createSchedule({
  beneficiaryHash: hash,
  lockerHash: hash,
  totalLovelace: 2_000_000n,
  startMs: now - 60_000,
  endMs: now + 180_000,
  recoveryMs: now + 86_400_000,
});

const builder = new TxBuilder({ network: "preprod", provider });
const lock = await builder.build(buildLockParts({ datum, networkId: 0 }), { payer: wallet });
await lock.sign();
await lock.submit();
console.log("lockTx", lock.txHash);

for (let i = 0; i < 40; i++) {
  const found = await provider.fetchUTxOs(lock.txHash).catch(() => []);
  if (found.length) break;
  await new Promise((r) => setTimeout(r, 15_000));
}
const scriptUtxos = await provider.fetchAddressUTxOs(vestingScriptAddress(0));
const vestingUtxo = scriptUtxos.find((u) => u.input.txHash === lock.txHash);
if (!vestingUtxo) throw new Error("lock UTxO not indexed yet");

const claim = await builder.build(
  buildClaimParts({ datum, vestingUtxo, validFrom: Date.now() }),
  { payer: wallet },
);
await claim.sign();
await claim.submit();
console.log("claimTx", claim.txHash);
