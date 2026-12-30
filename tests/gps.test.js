import test from "node:test";
import assert from "node:assert/strict";
import { readGpsSpeedKmh, speedKmhFromFixes } from "../src/gps.js";

test("uses the phone GPS speed when the fix includes it", () => {
  const speed = readGpsSpeedKmh(null, {
    timestamp: 2000,
    coords: { latitude: 12.97, longitude: 77.59, speed: 18 },
  });
  assert.equal(speed, 18 * 3.6);
});

test("derives speed from two GPS fixes when the phone omits speed", () => {
  const previous = { latitude: 12.97, longitude: 77.59, timestamp: 0 };
  const current = { latitude: 12.97, longitude: 77.5903, timestamp: 2000 };
  const derived = speedKmhFromFixes(previous, current);
  assert.ok(derived > 50 && derived < 70);
  const speed = readGpsSpeedKmh(previous, {
    timestamp: 2000,
    coords: { latitude: 12.97, longitude: 77.5903, speed: null },
  });
  assert.equal(speed, derived);
});
