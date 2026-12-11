import {
  cancelParts,
  claimParts,
  lockParts,
  vestedQuantity,
  vestingScript,
  type CancelParams,
  type ClaimParams,
  type LockParams,
  type VestingDatum,
} from "@contracts-library/meshjs";
import { applyCborEncoding, type PartEntry } from "@meshsdk/core";
import { bundledBlueprint } from "./blueprint.generated.js";

export type { VestingDatum } from "@contracts-library/meshjs";

const MAX_LOVELACE = 2n ** 64n - 1n;

export interface ScheduleInput {
  beneficiaryHash: string;
  lockerHash: string;
  totalLovelace: bigint | number;
  startMs: number;
  endMs: number;
  recoveryMs: number;
}

export interface ScheduleRow extends ScheduleInput {
  /** Percentage of the shared pool. Use a decimal string for exact input. */
  percent: string | number;
}

function credentialHash(hash: string, label: string): string {
  if (typeof hash !== "string" || !/^[0-9a-f]{56}$/i.test(hash)) {
    throw new Error(`${label} requires a 28-byte hexadecimal hash`);
  }
  return hash.toLowerCase();
}

function positiveLovelace(total: bigint | number): bigint {
  if ((typeof total !== "bigint" && !Number.isSafeInteger(total)) || total <= 0) {
    throw new Error("Total lovelace must be a positive integer (use bigint for large amounts)");
  }
  const lovelace = BigInt(total);
  if (lovelace > MAX_LOVELACE) {
    throw new Error("Total lovelace exceeds the unsigned 64-bit coin limit");
  }
  return lovelace;
}

function assertTime(time: number, label: string): void {
  if (!Number.isSafeInteger(time) || time < 0) {
    throw new Error(`${label} must be a non-negative, safe integer in POSIX milliseconds`);
  }
}

function assertScheduleTimes(startTime: number, endTime: number, recoveryTime: number): void {
  assertTime(startTime, "Start");
  assertTime(endTime, "End");
  assertTime(recoveryTime, "Recovery");
  if (!(startTime < endTime && endTime < recoveryTime)) {
    throw new Error("Invalid schedule: require startMs < endMs < recoveryMs");
  }
}

/** Create an ADA-only datum from the payment keys and terms of one stream. */
export function createSchedule(input: ScheduleInput): VestingDatum {
  const { startMs, endMs, recoveryMs } = input;
  assertScheduleTimes(startMs, endMs, recoveryMs);
  return {
    beneficiary: { kind: "key", hash: credentialHash(input.beneficiaryHash, "Beneficiary payment key") },
    locker: { kind: "key", hash: credentialHash(input.lockerHash, "Locker payment key") },
    vesting: [{ policyId: "", assetName: "", total: positiveLovelace(input.totalLovelace) }],
    startTime: startMs,
    endTime: endMs,
    recoveryTime: recoveryMs,
  };
}

/** Cumulative vested lovelace from the original schedule, before prior claims. */
export function claimableAt(datum: VestingDatum, nowMs: number): bigint {
  assertTime(nowMs, "Current time");
  assertScheduleTimes(datum.startTime, datum.endTime, datum.recoveryTime);
  const [ada] = datum.vesting;
  if (datum.vesting.length !== 1 || ada.policyId !== "" || ada.assetName !== "") {
    throw new Error("Expected a VestPay datum with one ADA entry");
  }
  return vestedQuantity(positiveLovelace(ada.total), datum.startTime, datum.endTime, nowMs);
}

function decimalPercent(percent: string | number): { units: bigint; places: number } {
  const [text, exponent = "0"] = typeof percent === "number"
    ? String(percent).split("e")
    : [percent.trim()];
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) {
    throw new Error("Each percent must be a positive decimal");
  }
  const [whole, fraction = ""] = text.split(".");
  const units = BigInt(whole + fraction);
  if (units === 0n) throw new Error("Each percent must be a positive decimal");
  return { units, places: fraction.length - Number(exponent) };
}

/** Split one pool by percentage. Ties for leftover lovelace go to earlier rows. */
export function composeSchedules(rows: readonly ScheduleRow[]): VestingDatum[] {
  if (rows.length === 0) throw new Error("At least one schedule row is required");
  const total = positiveLovelace(rows[0].totalLovelace);
  const percentages = rows.map((row) => {
    if (positiveLovelace(row.totalLovelace) !== total) {
      throw new Error("All schedule rows must share the same lovelace pool");
    }
    return decimalPercent(row.percent);
  });
  const scale = percentages.reduce((max, { places }) => Math.max(max, places), 0);
  const denominator = 100n * 10n ** BigInt(scale);
  const weights = percentages.map(({ units, places }) => units * 10n ** BigInt(scale - places));
  if (weights.reduce((sum, weight) => sum + weight, 0n) !== denominator) {
    throw new Error("Schedule percentages must sum to exactly 100%");
  }

  const allocations = weights.map((weight, index) => {
    const weightedTotal = total * weight;
    return { index, share: weightedTotal / denominator, remainder: weightedTotal % denominator };
  });
  // The remainder is smaller than the row count because every share was floored.
  const leftover = Number(total - allocations.reduce((sum, { share }) => sum + share, 0n));
  const ranked = [...allocations].sort((a, b) => {
    if (a.remainder === b.remainder) return a.index - b.index;
    return a.remainder > b.remainder ? -1 : 1;
  });
  for (const allocation of ranked.slice(0, leftover)) allocation.share += 1n;
  return rows.map((row, index) => {
    const totalLovelace = allocations[index].share;
    if (totalLovelace === 0n) {
      throw new Error(`Schedule row ${index + 1} receives zero lovelace`);
    }
    return createSchedule({ ...row, totalLovelace });
  });
}

function assertVestingScriptMatchesBlueprint(): void {
  const validator = bundledBlueprint?.validators.find(
    ({ title }) => title === "linear_vesting.linear_vesting.spend",
  );
  if (validator && applyCborEncoding(validator.compiledCode) !== vestingScript().code) {
    throw new Error("The local vesting validator differs from the pinned ContractsLibrary script");
  }
}

/** Lock value with an inline VestingDatum. */
export function buildLockParts(params: LockParams): PartEntry[] {
  const { startTime, endTime, recoveryTime, beneficiary, locker } = params.datum;
  assertScheduleTimes(startTime, endTime, recoveryTime);
  for (const [label, credential] of Object.entries({ beneficiary, locker })) {
    if (credential.kind !== "key" && credential.kind !== "script") {
      throw new Error(`Invalid ${label} credential kind`);
    }
    credentialHash(credential.hash, `The ${label} credential`);
  }
  assertVestingScriptMatchesBlueprint();
  return lockParts(params);
}

/** Spend the given vesting UTxO and preserve its required remainder. */
export function buildClaimParts(params: ClaimParams): PartEntry[] {
  assertTime(params.validFrom, "Validity start");
  assertVestingScriptMatchesBlueprint();
  return claimParts(params);
}

/** Recover the remaining value after the recovery boundary. */
export function buildCancelParts(params: CancelParams): PartEntry[] {
  const { startTime, endTime, recoveryTime } = params.datum;
  assertScheduleTimes(startTime, endTime, recoveryTime);
  assertTime(params.validFrom, "Validity start");
  if (params.validFrom <= recoveryTime) {
    throw new Error("Cancellation requires validFrom strictly after recoveryTime");
  }
  assertVestingScriptMatchesBlueprint();
  return cancelParts(params);
}
