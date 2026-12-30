import test from "node:test";
import assert from "node:assert/strict";
import { parseTyreSize, circumferenceM, wheelFrequencyHz } from "../src/tyre.js";

test("parses 205/55R16 and computes circumference", () => {
  const size = parseTyreSize("205/55R16");
  assert.deepEqual(size, { widthMm: 205, aspect: 55, rimIn: 16 });
  const circumference = circumferenceM(size);
  const sidewallMm = 205 * 55 / 100;
  const diameterMm = 16 * 25.4 + 2 * sidewallMm;
  assert.equal(circumference, Math.PI * diameterMm / 1000);
});

test("wheel frequency uses speed and circumference", () => {
  const circumference = circumferenceM(parseTyreSize("205/55R16"));
  const hz = wheelFrequencyHz(72, circumference);
  assert.equal(hz, (72 / 3.6) / circumference);
});

test("rejects a missing tyre size", () => {
  assert.throws(() => parseTyreSize(" "), /205\/55R16/);
});
