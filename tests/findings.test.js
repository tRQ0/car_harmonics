import test from "node:test";
import assert from "node:assert/strict";
import { classifyRun } from "../src/findings.js";

function analysis(overrides = {}) {
  return {
    oneX: 1,
    twoX: 0.2,
    oneXStandsOut: false,
    twoXStandsOut: false,
    notTiedStandsOut: false,
    ...overrides,
  };
}

function seat(id, label, overrides = {}) {
  return {
    id,
    label,
    usable: true,
    reason: null,
    analysis: analysis(overrides.analysis),
    ...overrides,
  };
}

const labels = {
  driver: "Driver",
  frontPassenger: "Front passenger",
  rearLeft: "Rear left",
  rearRight: "Rear right",
};

function four(mutator) {
  return Object.keys(labels).map((id) => mutator(seat(id, labels[id]), id));
}

test("reports wheel-speed shake and the clearly louder seat", () => {
  const seats = four((item, id) => seat(id, labels[id], {
    analysis: { oneX: id === "driver" ? 4 : 1, oneXStandsOut: id === "driver" },
  }));
  const result = classifyRun(seats);
  assert.equal(result.usable, true);
  assert.equal(result.abnormal, true);
  assert.equal(result.loudestSeat, "driver");
  assert.deepEqual(result.findings.map((finding) => finding.id), ["wheelSpeedShake", "loudestSeat"]);
});

test("does not claim a corner when wheel-speed shake is similar on every seat", () => {
  const seats = four((item, id) => seat(id, labels[id], {
    analysis: { oneX: 3, oneXStandsOut: true },
  }));
  const result = classifyRun(seats);
  assert.equal(result.findings.some((finding) => finding.id === "wheelSpeedShake"), true);
  assert.equal(result.findings.some((finding) => finding.id === "loudestSeat"), false);
});

test("reports twice-per-wheel shake", () => {
  const seats = four((item, id) => seat(id, labels[id], {
    analysis: { twoXStandsOut: id === "rearLeft" },
  }));
  const result = classifyRun(seats);
  assert.equal(result.findings.some((finding) => finding.id === "twicePerWheelShake"), true);
});

test("reports shake not tied to wheel speed", () => {
  const seats = four((item, id) => seat(id, labels[id], {
    analysis: { notTiedStandsOut: true },
  }));
  const result = classifyRun(seats);
  assert.equal(result.abnormal, true);
  assert.equal(result.findings.some((finding) => finding.id === "notTiedToWheelSpeed"), true);
});

test("reports no clear repeating shake without calling the car healthy", () => {
  const result = classifyRun(four((item) => item));
  assert.equal(result.abnormal, false);
  assert.equal(result.findings[0].id, "noClearRepeatingShake");
  assert.match(result.findings[0].detail, /does not prove/);
});

test("does not score an unusable run as healthy", () => {
  const seats = four((item, id) => (
    id === "rearRight" ? { ...item, usable: false, reason: "GPS is required", analysis: null } : item
  ));
  const result = classifyRun(seats);
  assert.equal(result.usable, false);
  assert.equal(result.abnormal, false);
  assert.equal(result.findings[0].id, "unusable");
});
