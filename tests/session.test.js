import test from "node:test";
import assert from "node:assert/strict";
import { createSession, SEATS } from "../src/session.js";

function recording(amplitude) {
  const samples = [];
  const rate = 50;
  for (let i = 0; i < rate * 16; i += 1) {
    const t = i / rate;
    const wave = amplitude * Math.sin(2 * Math.PI * 9.1 * t);
    samples.push({ tMs: t * 1000, ax: 0, ay: 0, az: wave, gx: 0, gy: 0, gz: 9.81 });
  }
  return {
    samples,
    gpsSpeedsKmh: Array.from({ length: 16 }, () => 65),
    motionGranted: true,
    gpsAvailable: true,
  };
}

test("scores four usable seats", () => {
  const session = createSession("205/55R16");
  for (const seat of SEATS) session.addSeat(seat.id, recording(0.02));
  const result = session.result();
  assert.equal(result.usable, true);
  assert.equal(result.findings.length > 0, true);
  assert.equal(result.graph.seats.length, 4);
  assert.ok(result.graph.seats.every((seat) => seat.spectrum.length > 0 && seat.wheelHz > 0));
});

test("missing seat is unusable", () => {
  const session = createSession("205/55R16");
  session.addSeat("driver", recording(0.02));
  const result = session.result();
  assert.equal(result.usable, false);
  assert.equal(result.findings[0].id, "unusable");
  assert.equal(result.graph, null);
});
