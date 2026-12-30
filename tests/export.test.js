import test from "node:test";
import assert from "node:assert/strict";
import { createSession, SEATS } from "../src/session.js";
import { buildCsv } from "../src/export.js";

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

test("exports one summary row per seat and spectrum points", () => {
  const session = createSession("205/55R16");
  for (const seat of SEATS) session.addSeat(seat.id, recording(seat.id === "driver" ? 0.45 : 0.08));
  const csv = buildCsv(session.result(), { recordedAt: "2026-12-30T07:30:00.000Z", sampleData: true });
  const lines = csv.trim().split("\n");
  assert.equal(lines[0].startsWith("record_type,recorded_at,sample_data,tyre_size"), true);
  const summary = lines.filter((line) => line.startsWith("summary,"));
  const spectrum = lines.filter((line) => line.startsWith("spectrum,"));
  assert.equal(summary.length, 4);
  assert.equal(spectrum.length > 4, true);
  assert.match(summary[0], /Driver/);
  assert.match(summary[0], /205\/55R16/);
  assert.match(summary[0], /65/);
  assert.match(csv, /Wheel-speed shake/);
});

test("exports an unusable seat without spectrum rows", () => {
  const session = createSession("205/55R16");
  session.addSeat("driver", {
    samples: [],
    gpsSpeedsKmh: [],
    motionGranted: true,
    gpsAvailable: false,
  });
  const csv = buildCsv(session.result(), { recordedAt: "2026-12-30T07:30:00.000Z", sampleData: false });
  assert.match(csv, /GPS is required/);
  assert.equal(csv.includes("\nspectrum,"), false);
});
