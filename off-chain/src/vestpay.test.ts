import {
  cancelParts,
  claimParts,
  lockParts,
  vestingScriptAddress,
} from "@contracts-library/meshjs";
import { applyCborEncoding, serializePlutusScript, type UTxO } from "@meshsdk/core";
import { describe, expect, it } from "vitest";
import {
  buildCancelParts,
  buildClaimParts,
  buildLockParts,
  bundledBlueprint,
  claimableAt,
  composeSchedules,
  createSchedule,
} from "./index.js";

const schedule = {
  beneficiaryHash: "a1".repeat(28),
  lockerHash: "B2".repeat(28),
  totalLovelace: 10_000_001n,
  startMs: 1000,
  endMs: 2000,
  recoveryMs: 3000,
};

describe("VestPay schedules", () => {
  it("composes key credentials and a single ADA entry", () => {
    expect(createSchedule(schedule)).toEqual({
      beneficiary: { kind: "key", hash: schedule.beneficiaryHash },
      locker: { kind: "key", hash: schedule.lockerHash.toLowerCase() },
      vesting: [{ policyId: "", assetName: "", total: 10_000_001n }],
      startTime: 1000,
      endTime: 2000,
      recoveryTime: 3000,
    });
  });

  it.each([
    [900, 0n],
    [1000, 0n],
    [1500, 5_000_000n],
    [2000, 10_000_001n],
    [3500, 10_000_001n],
  ])("vests the expected quantity at %i ms", (nowMs, vested) => {
    expect(claimableAt(createSchedule(schedule), nowMs)).toBe(vested);
  });

  it("preserves the ledger coin limit without rounding", () => {
    const totalLovelace = 2n ** 64n - 1n;
    expect(claimableAt(createSchedule({ ...schedule, totalLovelace }), 2000))
      .toBe(totalLovelace);
  });

  it.each([
    { beneficiaryHash: "a1".repeat(27) },
    { lockerHash: "zz".repeat(28) },
    { totalLovelace: 0n },
    { totalLovelace: 1.5 },
    { totalLovelace: Number.MAX_SAFE_INTEGER + 1 },
    { totalLovelace: 2n ** 64n },
    { startMs: -1 },
    { startMs: 1000.5 },
    { startMs: 2000 },
    { recoveryMs: 2000 },
    { recoveryMs: Infinity },
  ])("rejects an invalid schedule with %o", (override) => {
    expect(() => createSchedule({ ...schedule, ...override })).toThrow();
  });
});

describe("VestPay percentage allocations", () => {
  function rows(totalLovelace: bigint, ...percents: (string | number)[]) {
    return percents.map((percent, i) => ({
      ...schedule,
      beneficiaryHash: i.toString(16).padStart(56, "0"),
      totalLovelace,
      percent,
    }));
  }

  it("preserves exact large totals and breaks remainder ties in input order", () => {
    const total = 9_007_199_254_740_993n;
    const input = rows(total, 50, "50.0");
    const datums = composeSchedules(input);
    expect(datums.map(({ beneficiary }) => beneficiary.hash))
      .toEqual(input.map(({ beneficiaryHash }) => beneficiaryHash));
    const amounts = datums.map(({ vesting }) => vesting[0].total);
    expect(amounts).toEqual([4_503_599_627_370_497n, 4_503_599_627_370_496n]);
    expect(amounts.reduce((sum, amount) => sum + amount, 0n)).toBe(total);
  });

  it("assigns leftover lovelace to the largest fractional remainder", () => {
    const datums = composeSchedules(rows(10n, "33.33", "33.34", "33.33"));
    expect(datums.map(({ vesting }) => vesting[0].total)).toEqual([3n, 4n, 3n]);
  });

  it("uses decimal weights even if JavaScript prints a number in exponent notation", () => {
    const datums = composeSchedules(rows(1_000_000_000n, 1e-7, "99.9999999"));
    expect(datums.map(({ vesting }) => vesting[0].total)).toEqual([1n, 999_999_999n]);
  });

  it("requires positive percentages totaling exactly 100%", () => {
    expect(() => composeSchedules(rows(10n, "49.99", 50))).toThrow(/exactly 100%/);
    expect(() => composeSchedules(rows(10n, 100, 0))).toThrow(/positive decimal/);
    expect(() => composeSchedules(rows(10n, "invalid"))).toThrow(/positive decimal/);
  });

  it("rejects missing rows, inconsistent pools and a zero-lovelace share", () => {
    expect(() => composeSchedules([])).toThrow(/At least one schedule row/);
    const input = rows(10n, 50, 50);
    input[1].totalLovelace = 9n;
    expect(() => composeSchedules(input)).toThrow(/same lovelace pool/);
    expect(() => composeSchedules(rows(1n, 50, 50))).toThrow(/zero lovelace/);
  });
});

describe("VestPay transaction parts", () => {
  const datum = createSchedule(schedule);
  const vestingUtxo: UTxO = {
    input: { txHash: "ab".repeat(32), outputIndex: 0 },
    output: {
      address: vestingScriptAddress(0),
      amount: [{ unit: "lovelace", quantity: "10000001" }],
    },
  };

  const local = bundledBlueprint?.validators.find(
    ({ title }) => title === "linear_vesting.linear_vesting.spend",
  );
  it.skipIf(!bundledBlueprint)("derives the same preprod address from the compiled blueprint and SDK", () => {
    expect(local).toBeDefined();
    const script = {
      code: applyCborEncoding(local!.compiledCode),
      version: "V3" as const,
    };
    expect(serializePlutusScript(script, undefined, 0).address).toBe(vestingScriptAddress(0));
  });

  it("builds SDK lock parts and rejects a short-funded lock", () => {
    const params = { datum, networkId: 0 };
    expect(buildLockParts(params)).toEqual(lockParts(params));
    expect(() => buildLockParts({
      ...params,
      lockAssets: [{ unit: "lovelace", quantity: "10000000" }],
    })).toThrow(/short of the datum totals/);
  });

  it.each(["beneficiary", "locker"] as const)("rejects a malformed %s when locking", (party) => {
    const invalid = { ...datum, [party]: { ...datum[party], hash: "ff" } };
    expect(() => buildLockParts({ datum: invalid })).toThrow(/28-byte hexadecimal hash/);
  });

  it("builds SDK claim parts at the midpoint and at full vesting", () => {
    for (const validFrom of [1500, 2000]) {
      const params = { datum, vestingUtxo, validFrom };
      expect(buildClaimParts(params)).toEqual(claimParts(params));
    }
  });

  it("requires a valid cancellation lower bound strictly after recovery", () => {
    for (const validFrom of [2999, 3000]) {
      expect(() => buildCancelParts({ datum, vestingUtxo, validFrom })).toThrow(/strictly after/);
    }
    expect(() => buildCancelParts({ datum, vestingUtxo, validFrom: Infinity })).toThrow(/integer/);
    const params = { datum, vestingUtxo, validFrom: 3001 };
    expect(buildCancelParts(params)).toEqual(cancelParts(params));
  });
});
