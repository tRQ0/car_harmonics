import test from "node:test";
import assert from "node:assert/strict";
import { assessSeatRecording } from "../src/usability.js";

function flatSamples({ seconds = 20, rate = 50, jump = false } = {}) {
  const samples = [];
  const count = Math.round(seconds * rate);
  for (let i = 0; i < count; i += 1) {
    const shake = jump && i === 10 ? 8 : 0.05;
    samples.push({
      tMs: i * (1000 / rate),
      ax: shake,
      ay: 0,
      az: 0,
      gx: 0,
      gy: 0,
      gz: 9.81,
    });
  }
  return samples;
}

function steadySpeeds(speed = 65, count = 20) {
  return Array.from({ length: count }, () => speed);
}

test("accepts a flat steady recording", () => {
  const result = assessSeatRecording({
    samples: flatSamples(),
    gpsSpeedsKmh: steadySpeeds(),
    motionGranted: true,
    gpsAvailable: true,
  });
  assert.equal(result.usable, true);
  assert.equal(result.reason, null);
  assert.equal(result.medianSpeedKmh, 65);
  assert.ok(result.sampleRateHz >= 40);
});

test("rejects missing GPS", () => {
  const result = assessSeatRecording({
    samples: flatSamples(),
    gpsSpeedsKmh: [],
    motionGranted: true,
    gpsAvailable: false,
  });
  assert.equal(result.usable, false);
  assert.equal(result.reason, "GPS is required");
});

test("rejects speed outside 50 to 80 km/h", () => {
  const result = assessSeatRecording({
    samples: flatSamples(),
    gpsSpeedsKmh: steadySpeeds(40),
    motionGranted: true,
    gpsAvailable: true,
  });
  assert.equal(result.usable, false);
  assert.equal(result.reason, "Median GPS speed must be between 50 and 80 km/h");
});

test("rejects GPS wander above 5 km/h", () => {
  const speeds = steadySpeeds(65);
  speeds[3] = 72;
  const result = assessSeatRecording({
    samples: flatSamples(),
    gpsSpeedsKmh: speeds,
    motionGranted: true,
    gpsAvailable: true,
  });
  assert.equal(result.usable, false);
  assert.equal(result.reason, "GPS speed wandered by more than 5 km/h");
});

test("rejects a tilted phone", () => {
  const samples = flatSamples().map((sample, index) => (
    index === 0 ? sample : { ...sample, gx: 9.81, gz: 0 }
  ));
  const result = assessSeatRecording({
    samples,
    gpsSpeedsKmh: steadySpeeds(),
    motionGranted: true,
    gpsAvailable: true,
  });
  assert.equal(result.usable, false);
  assert.equal(result.reason, "Keep the phone flat on the seat");
});
