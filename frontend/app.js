import { paymentKeyHash } from "./cardano.js";
import "./wallet.js";

const byId = id => document.getElementById(id);
const form = byId("schedule");
const datumPreview = byId("datum");
const claimable = byId("claimable");
const streamState = byId("stream-state");
const progress = byId("progress");
const timeline = byId("timeline");
const previewStatus = byId("preview-status");
const utcDate = new Intl.DateTimeFormat("en", {
  dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
});
const wholeAda = new Intl.NumberFormat("en");
const ada = 1_000_000n;
const maxLovelace = 2n ** 64n - 1n;
let schedule;

function parseAda(value) {
  const text = value.trim();
  if (!/^(?:\d+(?:\.\d{0,6})?|\.\d{1,6})$/.test(text)) {
    throw new Error("Enter an ADA amount with up to six decimal places.");
  }
  const [major, minor = ""] = text.split(".");
  const lovelace = BigInt(major) * ada + BigInt(minor.padEnd(6, "0"));
  if (lovelace <= 0n) throw new Error("Enter an amount greater than zero.");
  if (lovelace > maxLovelace) throw new Error("The amount exceeds Cardano's coin field limit.");
  return lovelace;
}

function formatAda(lovelace) {
  const fraction = (lovelace % ada).toString().padStart(6, "0").replace(/0+$/, "");
  return wholeAda.format(lovelace / ada) + (fraction ? `.${fraction}` : "");
}

function readField(id, parse) {
  const field = byId(id);
  try {
    return parse(field.value);
  } catch (error) {
    field.setCustomValidity(error.message);
    field.reportValidity();
    throw error;
  }
}

function readSchedule() {
  const beneficiary = readField("beneficiary", paymentKeyHash);
  const locker = readField("locker", paymentKeyHash);
  const total = readField("amount", parseAda);
  // The HTML datetime-local numeric value uses a zone-free epoch. Treat the
  // entered clock time as UTC, as labeled in the form.
  const dateValue = (id) => {
    const ms = byId(id).valueAsNumber;
    if (!Number.isSafeInteger(ms) || ms < 0 || ms > 8_640_000_000_000_000) {
      throw new Error("Choose a valid UTC date on or after January 1, 1970.");
    }
    return ms;
  };
  const startTime = readField("start", () => dateValue("start"));
  const endTime = readField("end", () => {
    const end = dateValue("end");
    if (!(end > startTime)) throw new Error("Choose an end time after the start.");
    return end;
  });
  const recoveryTime = readField("recovery", () => {
    const recovery = dateValue("recovery");
    if (!(recovery > endTime)) throw new Error("Choose a recovery time after the end.");
    return recovery;
  });
  return {
    beneficiary: { kind: "key", hash: beneficiary },
    locker: { kind: "key", hash: locker },
    vesting: [{ policyId: "", assetName: "", total }],
    startTime,
    endTime,
    recoveryTime,
  };
}

function writeTime(id, ms) {
  const date = byId(id);
  date.dateTime = new Date(ms).toISOString();
  date.textContent = utcDate.format(ms) + " UTC";
}

function updatePreview() {
  if (!schedule) return;
  const { startTime, endTime, recoveryTime, vesting } = schedule;
  const now = Date.now();
  // Mirror ContractsLibrary vestedQuantity using exact lovelace arithmetic.
  const elapsed = Math.min(endTime - startTime, Math.max(0, now - startTime));
  const duration = BigInt(endTime - startTime);
  const vested = (vesting[0].total * BigInt(elapsed)) / duration;
  const basisPoints = Number(BigInt(elapsed) * 10_000n / duration);
  const amount = formatAda(vested);
  claimable.textContent = amount;
  claimable.parentElement.classList.toggle("claimable-compact", amount.length > 12);
  progress.value = basisPoints;
  byId("percent").textContent = `${basisPoints / 100}%`;
  streamState.dataset.active = String(now >= startTime && now < endTime);
  if (now < startTime) streamState.textContent = "Scheduled";
  else if (now < endTime) streamState.textContent = "Vesting";
  else if (now <= recoveryTime) streamState.textContent = "Fully vested";
  else streamState.textContent = "Recovery eligible";
}

form.addEventListener("invalid", event => {
  event.target.setAttribute("aria-invalid", "true");
}, true);

form.addEventListener("input", event => {
  // Changing either side of a time constraint can resolve its error.
  for (const field of form.querySelectorAll("input")) {
    field.setCustomValidity("");
    if (field.validity.valid || field === event.target) field.removeAttribute("aria-invalid");
  }
  if (!schedule) return;
  schedule = undefined;
  claimable.textContent = "—";
  claimable.parentElement.classList.remove("claimable-compact");
  byId("total").textContent = "Preview the updated schedule to recalculate.";
  streamState.textContent = "Awaiting preview";
  streamState.dataset.active = "false";
  timeline.hidden = true;
  datumPreview.textContent = "Preview the updated schedule to see its JSON.";
  previewStatus.textContent = "";
});

form.addEventListener("submit", event => {
  event.preventDefault();
  try {
    schedule = readSchedule();
  } catch {
    return;
  }
  byId("total").textContent = `of ${formatAda(schedule.vesting[0].total)} ADA scheduled`;
  writeTime("starts-at", schedule.startTime);
  writeTime("ends-at", schedule.endTime);
  writeTime("recovers-at", schedule.recoveryTime);
  datumPreview.textContent = JSON.stringify(schedule, (_key, value) =>
    typeof value === "bigint" ? value.toString() : value, 2);
  timeline.hidden = false;
  updatePreview();
  byId("preview-heading").focus();
  previewStatus.textContent = "Schedule preview updated.";
});

setInterval(() => {
  if (!document.hidden) updatePreview();
}, 1000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) updatePreview();
});
