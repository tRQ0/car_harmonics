import test from "node:test";
import assert from "node:assert/strict";
import { analyseSeat } from "../src/spectrum.js";

function toneSamples(hz, amplitude, seconds = 16, rate = 50) {
  const samples = [];
  const count = Math.round(seconds * rate);
  for (let i = 0; i < count; i += 1) {
    const t = i / rate;
    const wave = amplitude * Math.sin(2 * Math.PI * hz * t);
    samples.push({
      tMs: t * 1000,
      ax: 0,
      ay: 0,
      az: wave,
      gx: 0,
      gy: 0,
      gz: 9.81 + wave,
    });
  }
  return samples;
}

test("marks a 1x wheel tone as standing out", () => {
  const wheelHz = 9;
  const result = analyseSeat(toneSamples(wheelHz, 0.4), wheelHz);
  assert.equal(result.oneXStandsOut, true);
  assert.equal(result.twoXStandsOut, false);
  assert.ok(result.measurableLimitHz >= 20);
});

test("marks a 2x wheel tone as standing out", () => {
  const wheelHz = 9;
  const result = analyseSeat(toneSamples(wheelHz * 2, 0.4), wheelHz);
  assert.equal(result.twoXStandsOut, true);
});

test("marks a tone away from wheel speed as not tied", () => {
  const result = analyseSeat(toneSamples(14, 0.4), 9);
  assert.equal(result.notTiedStandsOut, true);
  assert.equal(result.oneXStandsOut, false);
  assert.equal(result.twoXStandsOut, false);
});

test("returns spectrum points with the wheel tone as the peak", () => {
  const result = analyseSeat(toneSamples(9, 0.4), 9);
  assert.ok(result.spectrum.length > 10);
  assert.ok(result.spectrum.every((point) => point.hz >= 2 && point.hz <= result.measurableLimitHz));
  const peak = result.spectrum.reduce((best, point) => (point.level > best.level ? point : best));
  assert.ok(Math.abs(peak.hz - 9) < 1);
});

test("does not mark quiet noise as a wheel-speed shake", () => {
  const samples = toneSamples(9, 0).map((sample, index) => {
    const noise = Math.sin(index * 12.9898) * 43758.5453;
    const unit = noise - Math.floor(noise);
    return { ...sample, az: (unit - 0.5) * 0.0002, gz: 9.81 };
  });
  const result = analyseSeat(samples, 9);
  assert.equal(result.oneXStandsOut, false);
  assert.equal(result.notTiedStandsOut, false);
});
