# Seat Harmonics Check Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a phone web app that records cabin vibration on four seats and reports harmonic screening findings from GPS speed and tyre size.

**Architecture:** Pure analysis modules parse tyre size, judge whether a seat recording is usable, build a spectrum, and classify findings. The browser page reads GPS and motion, keeps every sample on the phone, and walks through the four screens. Fixture query parameters supply sample recordings so the screens can be walked through without a car.

**Tech Stack:** Static HTML, CSS, and JavaScript modules. Node.js built-in test runner. No server, no upload, no framework.

## Global Constraints

- One phone is moved across four seats in this order: driver, front passenger, rear left, rear right.
- A seat recording lasts 20 seconds and starts only after GPS speed is steady.
- Speed comes from the phone GPS only. There is no typed speed.
- Tyre size is required. Circumference uses sidewall height mm = `width * aspect / 100`, overall diameter mm = `rim * 25.4 + 2 * sidewall height`, circumference m = `pi * overall diameter / 1000`.
- Wheel frequency Hz = `(speed km/h / 3.6) / circumference m`.
- A seat recording is usable only when motion permission and GPS are available, the phone stays flat, median GPS speed is between 50 and 80 km/h, GPS speed stays within 5 km/h of that median, and at least 15 seconds of motion samples were captured at a measured rate of at least 40 samples per second.
- Flat means the median gravity direction stays within 25 degrees of the starting direction, and fewer than 5 percent of samples jump by more than 4 m/s² from the previous sample.
- The 1x window is the expected wheel frequency plus or minus 12 percent. The 2x window is twice the expected wheel frequency plus or minus 12 percent.
- A peak stands out when the strongest level inside its window is at least 3 times the median level of the spectrum from 2 Hz up to the measurable limit, excluding the 1x and 2x windows.
- A seat counts as clearly louder when its wheel-speed strength is at least 1.8 times the median of the other three seats.
- An unusable run is not scored as healthy.
- The app does not diagnose a tyre bubble and does not name a confirmed fault.
- Tyre size, GPS, and motion stay on the phone. Nothing is uploaded.
- A passenger should run the phone. The driver watches the road.

---

## File structure

- Create: `package.json` — test script only
- Create: `index.html` — four screens
- Create: `styles.css` — phone layout
- Create: `src/tyre.js` — tyre size, circumference, wheel frequency
- Create: `src/usability.js` — seat recording gates
- Create: `src/spectrum.js` — resample, gravity removal, spectrum, window strength
- Create: `src/findings.js` — finding rules
- Create: `src/session.js` — four-seat session
- Create: `src/fixtures.js` — sample recordings for screen walkthroughs
- Create: `src/app.js` — screen flow and live sensors
- Create: `tests/tyre.test.js`
- Create: `tests/usability.test.js`
- Create: `tests/spectrum.test.js`
- Create: `tests/findings.test.js`
- Create: `tests/session.test.js`
- Modify: `README.md` — how to open and test the app

---

### Task 1: Tyre size and wheel frequency

**Files:**
- Create: `package.json`
- Create: `src/tyre.js`
- Test: `tests/tyre.test.js`

**Interfaces:**
- Consumes: nothing
- Produces:
  - `parseTyreSize(text)` returns `{ widthMm, aspect, rimIn }` or throws `Error("Enter a tyre size such as 205/55R16")`
  - `circumferenceM(size)` returns a number of metres
  - `wheelFrequencyHz(speedKmh, circumference)` returns hertz

- [ ] **Step 1: Write the failing test**

Create `package.json`:

```json
{
  "name": "seat-harmonics-check",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
```

Create `tests/tyre.test.js`:

```js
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/tyre.test.js`
Expected: FAIL because `src/tyre.js` does not exist

- [ ] **Step 3: Write minimal implementation**

Create `src/tyre.js`:

```js
const SIZE_PATTERN = /^(\d{3})\s*\/\s*(\d{2})\s*R\s*(\d{2})$/i;

export function parseTyreSize(text) {
  const match = String(text ?? "").trim().match(SIZE_PATTERN);
  if (!match) {
    throw new Error("Enter a tyre size such as 205/55R16");
  }
  return {
    widthMm: Number(match[1]),
    aspect: Number(match[2]),
    rimIn: Number(match[3]),
  };
}

export function circumferenceM(size) {
  const sidewallMm = size.widthMm * size.aspect / 100;
  const diameterMm = size.rimIn * 25.4 + 2 * sidewallMm;
  return Math.PI * diameterMm / 1000;
}

export function wheelFrequencyHz(speedKmh, circumference) {
  return (speedKmh / 3.6) / circumference;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/tyre.test.js`
Expected: PASS, 3 tests

- [ ] **Step 5: Commit**

```bash
git add package.json src/tyre.js tests/tyre.test.js
git commit -m "feat: parse tyre size and wheel frequency"
```

---

### Task 2: Seat recording usability

**Files:**
- Create: `src/usability.js`
- Test: `tests/usability.test.js`

**Interfaces:**
- Consumes: nothing from Task 1
- Produces: `assessSeatRecording({ samples, gpsSpeedsKmh, motionGranted, gpsAvailable })` returns `{ usable, reason, medianSpeedKmh, sampleRateHz }`
  - `samples` items are `{ tMs, ax, ay, az, gx, gy, gz }` where `a*` is linear acceleration in m/s² and `g*` is acceleration including gravity
  - `reason` is `null` when usable, otherwise one of: `Motion permission is required`, `GPS is required`, `Need at least 15 seconds of motion samples`, `Motion sample rate is below 40 per second`, `Median GPS speed must be between 50 and 80 km/h`, `GPS speed wandered by more than 5 km/h`, `Keep the phone flat on the seat`

- [ ] **Step 1: Write the failing test**

Create `tests/usability.test.js`:

```js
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/usability.test.js`
Expected: FAIL because `src/usability.js` does not exist

- [ ] **Step 3: Write minimal implementation**

Create `src/usability.js`:

```js
function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function magnitude(x, y, z) {
  return Math.hypot(x, y, z);
}

function angleDegrees(a, b) {
  const denom = magnitude(a.x, a.y, a.z) * magnitude(b.x, b.y, b.z);
  if (denom === 0) return 180;
  const cosine = Math.min(1, Math.max(-1, (a.x * b.x + a.y * b.y + a.z * b.z) / denom));
  return Math.acos(cosine) * 180 / Math.PI;
}

export function assessSeatRecording({ samples, gpsSpeedsKmh, motionGranted, gpsAvailable }) {
  if (!motionGranted) {
    return { usable: false, reason: "Motion permission is required", medianSpeedKmh: null, sampleRateHz: null };
  }
  if (!gpsAvailable || gpsSpeedsKmh.length === 0) {
    return { usable: false, reason: "GPS is required", medianSpeedKmh: null, sampleRateHz: null };
  }
  if (samples.length < 2) {
    return { usable: false, reason: "Need at least 15 seconds of motion samples", medianSpeedKmh: null, sampleRateHz: null };
  }

  const durationS = (samples[samples.length - 1].tMs - samples[0].tMs) / 1000;
  const sampleRateHz = (samples.length - 1) / durationS;
  const medianSpeedKmh = median(gpsSpeedsKmh);

  if (durationS < 15) {
    return { usable: false, reason: "Need at least 15 seconds of motion samples", medianSpeedKmh, sampleRateHz };
  }
  if (sampleRateHz < 40) {
    return { usable: false, reason: "Motion sample rate is below 40 per second", medianSpeedKmh, sampleRateHz };
  }
  if (medianSpeedKmh < 50 || medianSpeedKmh > 80) {
    return { usable: false, reason: "Median GPS speed must be between 50 and 80 km/h", medianSpeedKmh, sampleRateHz };
  }
  if (gpsSpeedsKmh.some((speed) => Math.abs(speed - medianSpeedKmh) > 5)) {
    return { usable: false, reason: "GPS speed wandered by more than 5 km/h", medianSpeedKmh, sampleRateHz };
  }

  const start = { x: samples[0].gx, y: samples[0].gy, z: samples[0].gz };
  const angles = samples.map((sample) => angleDegrees(start, { x: sample.gx, y: sample.gy, z: sample.gz }));
  let jumps = 0;
  for (let i = 1; i < samples.length; i += 1) {
    const delta = magnitude(
      samples[i].ax - samples[i - 1].ax,
      samples[i].ay - samples[i - 1].ay,
      samples[i].az - samples[i - 1].az,
    );
    if (delta > 4) jumps += 1;
  }
  if (median(angles) > 25 || jumps / (samples.length - 1) >= 0.05) {
    return { usable: false, reason: "Keep the phone flat on the seat", medianSpeedKmh, sampleRateHz };
  }

  return { usable: true, reason: null, medianSpeedKmh, sampleRateHz };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/usability.test.js`
Expected: PASS, 5 tests

- [ ] **Step 5: Commit**

```bash
git add src/usability.js tests/usability.test.js
git commit -m "feat: reject unusable seat recordings"
```

---

### Task 3: Spectrum analyser

**Files:**
- Create: `src/spectrum.js`
- Test: `tests/spectrum.test.js`

**Interfaces:**
- Consumes: samples shaped like Task 2
- Produces: `analyseSeat(samples, wheelHz)` returns `{ sampleRateHz, measurableLimitHz, oneX, twoX, strongestHz, strongestLevel, medianOutside, oneXStandsOut, twoXStandsOut, notTiedStandsOut }`
  - `oneX` and `twoX` are the strongest spectrum levels inside those windows
  - A window stands out when its level is at least 3 times `medianOutside`

- [ ] **Step 1: Write the failing test**

Create `tests/spectrum.test.js`:

```js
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

test("does not mark quiet noise as a wheel-speed shake", () => {
  const samples = toneSamples(9, 0).map((sample, index) => ({
    ...sample,
    az: ((index % 7) - 3) * 0.0001,
    gz: 9.81,
  }));
  const result = analyseSeat(samples, 9);
  assert.equal(result.oneXStandsOut, false);
  assert.equal(result.notTiedStandsOut, false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/spectrum.test.js`
Expected: FAIL because `src/spectrum.js` does not exist

- [ ] **Step 3: Write minimal implementation**

Create `src/spectrum.js`:

```js
function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function verticalSeries(samples) {
  const gx = median(samples.map((sample) => sample.gx));
  const gy = median(samples.map((sample) => sample.gy));
  const gz = median(samples.map((sample) => sample.gz));
  const norm = Math.hypot(gx, gy, gz) || 1;
  const ux = gx / norm;
  const uy = gy / norm;
  const uz = gz / norm;
  const projected = samples.map((sample) => sample.ax * ux + sample.ay * uy + sample.az * uz);
  const mean = projected.reduce((sum, value) => sum + value, 0) / projected.length;
  return projected.map((value) => value - mean);
}

function resample(samples, series) {
  const start = samples[0].tMs;
  const end = samples[samples.length - 1].tMs;
  const rate = (samples.length - 1) / ((end - start) / 1000);
  const step = 1000 / rate;
  const values = [];
  let index = 0;
  for (let t = start; t <= end; t += step) {
    while (index < samples.length - 2 && samples[index + 1].tMs < t) index += 1;
    const left = samples[index];
    const right = samples[index + 1] ?? left;
    const span = right.tMs - left.tMs || 1;
    const mix = (t - left.tMs) / span;
    values.push(series[index] + (series[index + 1] ?? series[index] - series[index]) * mix);
  }
  return { values, rate };
}

function fftMagnitudes(values) {
  let size = 1;
  while (size < values.length) size *= 2;
  const real = new Array(size).fill(0);
  const imag = new Array(size).fill(0);
  for (let i = 0; i < values.length; i += 1) {
    const hann = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (values.length - 1)));
    real[i] = values[i] * hann;
  }
  for (let i = 1, j = 0; i < size; i += 1) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
  }
  for (let length = 2; length <= size; length *= 2) {
    const angle = -2 * Math.PI / length;
    const wLenReal = Math.cos(angle);
    const wLenImag = Math.sin(angle);
    for (let i = 0; i < size; i += length) {
      let wReal = 1;
      let wImag = 0;
      for (let j = 0; j < length / 2; j += 1) {
        const even = i + j;
        const odd = i + j + length / 2;
        const oddReal = real[odd] * wReal - imag[odd] * wImag;
        const oddImag = real[odd] * wImag + imag[odd] * wReal;
        real[odd] = real[even] - oddReal;
        imag[odd] = imag[even] - oddImag;
        real[even] += oddReal;
        imag[even] += oddImag;
        const nextReal = wReal * wLenReal - wImag * wLenImag;
        wImag = wReal * wLenImag + wImag * wLenReal;
        wReal = nextReal;
      }
    }
  }
  const magnitudes = [];
  for (let i = 0; i <= size / 2; i += 1) {
    magnitudes.push(Math.hypot(real[i], imag[i]) / values.length);
  }
  return { magnitudes, size };
}

function inWindow(hz, centre) {
  return hz >= centre * 0.88 && hz <= centre * 1.12;
}

function strongestInWindow(magnitudes, size, rate, centre) {
  let strongest = 0;
  for (let i = 0; i < magnitudes.length; i += 1) {
    const hz = i * rate / size;
    if (inWindow(hz, centre)) strongest = Math.max(strongest, magnitudes[i]);
  }
  return strongest;
}

export function analyseSeat(samples, wheelHz) {
  const series = verticalSeries(samples);
  const { values, rate } = resample(samples, series);
  const { magnitudes, size } = fftMagnitudes(values);
  const measurableLimitHz = rate / 2;
  const oneX = strongestInWindow(magnitudes, size, rate, wheelHz);
  const twoX = strongestInWindow(magnitudes, size, rate, wheelHz * 2);
  const outside = [];
  let strongestLevel = 0;
  let strongestHz = 0;
  for (let i = 0; i < magnitudes.length; i += 1) {
    const hz = i * rate / size;
    if (hz < 2 || hz > measurableLimitHz) continue;
    if (magnitudes[i] > strongestLevel) {
      strongestLevel = magnitudes[i];
      strongestHz = hz;
    }
    if (!inWindow(hz, wheelHz) && !inWindow(hz, wheelHz * 2)) outside.push(magnitudes[i]);
  }
  const medianOutside = median(outside);
  const threshold = medianOutside * 3;
  const oneXStandsOut = medianOutside > 0 && oneX >= threshold;
  const twoXStandsOut = medianOutside > 0 && twoX >= threshold;
  const notTiedStandsOut = medianOutside > 0
    && strongestLevel >= threshold
    && !inWindow(strongestHz, wheelHz)
    && !inWindow(strongestHz, wheelHz * 2);
  return {
    sampleRateHz: rate,
    measurableLimitHz,
    oneX,
    twoX,
    strongestHz,
    strongestLevel,
    medianOutside,
    oneXStandsOut,
    twoXStandsOut,
    notTiedStandsOut,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/spectrum.test.js`
Expected: PASS, 4 tests

- [ ] **Step 5: Commit**

```bash
git add src/spectrum.js tests/spectrum.test.js
git commit -m "feat: measure wheel-speed spectrum peaks"
```

---

### Task 4: Finding rules

**Files:**
- Create: `src/findings.js`
- Test: `tests/findings.test.js`

**Interfaces:**
- Consumes: seat analysis objects from Task 3, plus usability from Task 2
- Produces: `classifyRun(seats)` where each seat is `{ id, label, usable, reason, analysis }` and `id` is one of `driver`, `frontPassenger`, `rearLeft`, `rearRight`
- Returns `{ usable, abnormal, loudestSeat, findings }`
- Each finding is `{ id, title, detail }`
- Finding ids: `unusable`, `wheelSpeedShake`, `twicePerWheelShake`, `loudestSeat`, `notTiedToWheelSpeed`, `noClearRepeatingShake`

- [ ] **Step 1: Write the failing test**

Create `tests/findings.test.js`:

```js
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/findings.test.js`
Expected: FAIL because `src/findings.js` does not exist

- [ ] **Step 3: Write minimal implementation**

Create `src/findings.js`:

```js
function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function classifyRun(seats) {
  const blocked = seats.find((seat) => !seat.usable || !seat.analysis);
  if (blocked || seats.length !== 4) {
    return {
      usable: false,
      abnormal: false,
      loudestSeat: null,
      findings: [{
        id: "unusable",
        title: "This run cannot be scored",
        detail: blocked?.reason ?? "All four seat recordings are required. An unusable run is not scored as healthy.",
      }],
    };
  }

  const findings = [];
  const wheelSpeedShake = seats.some((seat) => seat.analysis.oneXStandsOut);
  const twicePerWheelShake = seats.some((seat) => seat.analysis.twoXStandsOut);
  const notTied = seats.some((seat) => seat.analysis.notTiedStandsOut);
  const loudest = [...seats].sort((a, b) => b.analysis.oneX - a.analysis.oneX)[0];
  const others = seats.filter((seat) => seat.id !== loudest.id).map((seat) => seat.analysis.oneX);
  const clearlyLouder = loudest.analysis.oneX >= 1.8 * median(others);

  if (wheelSpeedShake) {
    findings.push({
      id: "wheelSpeedShake",
      title: "Wheel-speed shake",
      detail: "A shake once per wheel turn stands out. This can come from imbalance, runout, tyre uniformity, a flat spot, or another wheel or tyre problem. It is a screening hint, not a confirmed fault.",
    });
  }
  if (twicePerWheelShake) {
    findings.push({
      id: "twicePerWheelShake",
      title: "Twice-per-wheel shake",
      detail: "A shake twice per wheel turn stands out. This can come from an out-of-round tyre or wheel. It is a screening hint, not a confirmed fault.",
    });
  }
  if (clearlyLouder) {
    findings.push({
      id: "loudestSeat",
      title: `Loudest seat: ${loudest.label}`,
      detail: "This seat was clearly stronger at wheel speed. Cabin structure couples vibration, so the loudest seat is a hint about that corner.",
    });
  }
  if (notTied) {
    findings.push({
      id: "notTiedToWheelSpeed",
      title: "Shake not tied to wheel speed",
      detail: "The strongest repeating shake is not at wheel speed. This can come from the engine, exhaust, or road surface. The app does not name the part.",
    });
  }
  if (findings.length === 0) {
    findings.push({
      id: "noClearRepeatingShake",
      title: "No clear repeating shake",
      detail: "No peak stood out. This does not prove the car is healthy.",
    });
  }

  return {
    usable: true,
    abnormal: wheelSpeedShake || twicePerWheelShake || clearlyLouder || notTied,
    loudestSeat: loudest.id,
    findings,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/findings.test.js`
Expected: PASS, 6 tests

- [ ] **Step 5: Commit**

```bash
git add src/findings.js tests/findings.test.js
git commit -m "feat: classify harmonic screening findings"
```

---

### Task 5: Four-seat session

**Files:**
- Create: `src/session.js`
- Test: `tests/session.test.js`

**Interfaces:**
- Consumes: `assessSeatRecording`, `analyseSeat`, `classifyRun`, `circumferenceM`, `wheelFrequencyHz`
- Produces:
  - `SEATS` = `[{ id: "driver", label: "Driver" }, { id: "frontPassenger", label: "Front passenger" }, { id: "rearLeft", label: "Rear left" }, { id: "rearRight", label: "Rear right" }]`
  - `createSession(tyreSizeText)` returns a session object
  - `session.addSeat(seatId, recording)` stores one seat
  - `session.result()` returns the `classifyRun` result, or an unusable result if a seat is missing

- [ ] **Step 1: Write the failing test**

Create `tests/session.test.js`:

```js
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
});

test("missing seat is unusable", () => {
  const session = createSession("205/55R16");
  session.addSeat("driver", recording(0.02));
  const result = session.result();
  assert.equal(result.usable, false);
  assert.equal(result.findings[0].id, "unusable");
});
```

The 9.1 Hz tone assumes 65 km/h and 205/55R16. Wheel frequency for that pair is about 9.1 Hz, so a quiet 0.02 amplitude may or may not stand out. The session test only needs a usable score, so either finding is acceptable.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/session.test.js`
Expected: FAIL because `src/session.js` does not exist

- [ ] **Step 3: Write minimal implementation**

Create `src/session.js`:

```js
import { parseTyreSize, circumferenceM, wheelFrequencyHz } from "./tyre.js";
import { assessSeatRecording } from "./usability.js";
import { analyseSeat } from "./spectrum.js";
import { classifyRun } from "./findings.js";

export const SEATS = [
  { id: "driver", label: "Driver" },
  { id: "frontPassenger", label: "Front passenger" },
  { id: "rearLeft", label: "Rear left" },
  { id: "rearRight", label: "Rear right" },
];

export function createSession(tyreSizeText) {
  const size = parseTyreSize(tyreSizeText);
  const circumference = circumferenceM(size);
  const seats = new Map();

  return {
    circumference,
    addSeat(seatId, recording) {
      const gate = assessSeatRecording(recording);
      const wheelHz = gate.medianSpeedKmh == null ? null : wheelFrequencyHz(gate.medianSpeedKmh, circumference);
      const analysis = gate.usable ? analyseSeat(recording.samples, wheelHz) : null;
      const seat = SEATS.find((item) => item.id === seatId);
      seats.set(seatId, {
        id: seatId,
        label: seat.label,
        usable: gate.usable,
        reason: gate.reason,
        analysis,
      });
      return seats.get(seatId);
    },
    result() {
      const ordered = SEATS.map((seat) => seats.get(seat.id) ?? {
        id: seat.id,
        label: seat.label,
        usable: false,
        reason: "All four seat recordings are required",
        analysis: null,
      });
      return classifyRun(ordered);
    },
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/session.test.js`
Expected: PASS, 2 tests

- [ ] **Step 5: Commit**

```bash
git add src/session.js tests/session.test.js
git commit -m "feat: collect four seat recordings into one result"
```

---

### Task 6: Phone screens

**Files:**
- Create: `index.html`
- Create: `styles.css`
- Create: `src/fixtures.js`
- Create: `src/app.js`
- Modify: `README.md`

**Interfaces:**
- Consumes: `createSession`, `SEATS`, `parseTyreSize`
- Produces: a page with screens `start`, `tyre`, `seat`, and `findings`
- Query `?fixture=gps-fail` walks to an unusable GPS result
- Query `?fixture=complete` walks through four sample seats and shows findings
- Live mode uses `DeviceMotionEvent` and `navigator.geolocation`
- Fixture results are labeled `Sample data`

- [ ] **Step 1: Write the screen markup and styles**

Create `index.html`:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Seat harmonics check</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main>
    <section id="start">
      <h1>Seat harmonics check</h1>
      <p>This screens cabin vibration. It does not diagnose a tyre bubble or name a confirmed fault.</p>
      <p>A visible sidewall bubble means do not drive on that tyre. Look at the tyre.</p>
      <p>A passenger should run the phone. The driver watches the road.</p>
      <button id="start-button" type="button">Start</button>
    </section>

    <section id="tyre" hidden>
      <h1>Tyre size</h1>
      <label for="tyre-size">Size on the sidewall</label>
      <input id="tyre-size" name="tyre-size" placeholder="205/55R16" autocomplete="off">
      <p id="tyre-error" role="alert"></p>
      <button id="tyre-button" type="button">Continue</button>
    </section>

    <section id="seat" hidden>
      <h1 id="seat-title">Driver seat</h1>
      <p>Lay the phone flat on this seat. Hold a steady speed between 50 and 80 km/h.</p>
      <p id="seat-status">Waiting for steady GPS speed.</p>
      <p id="seat-speed">GPS speed: —</p>
      <button id="seat-button" type="button">Record this seat</button>
    </section>

    <section id="findings" hidden>
      <h1 id="findings-title">Findings</h1>
      <p id="sample-note" hidden>Sample data</p>
      <ul id="findings-list"></ul>
      <button id="again-button" type="button">Check again</button>
    </section>
  </main>
  <script type="module" src="src/app.js"></script>
</body>
</html>
```

Create `styles.css`:

```css
:root {
  color: #1c1c1c;
  background: #f4f1ea;
  font-family: Georgia, serif;
}
body { margin: 0; }
main { max-width: 36rem; margin: 0 auto; padding: 1.5rem; }
h1 { font-size: 1.8rem; line-height: 1.2; }
button, input { font: inherit; }
button { margin-top: 1rem; padding: 0.7rem 1rem; }
input { display: block; width: 100%; margin-top: 0.4rem; padding: 0.6rem; }
[hidden] { display: none !important; }
#findings-list { padding-left: 1.2rem; }
#findings-list li { margin: 0.8rem 0; }
```

- [ ] **Step 2: Write fixtures and the screen flow**

Create `src/fixtures.js`:

```js
function toneRecording(amplitude, wheelHz = 9.1) {
  const samples = [];
  const rate = 50;
  for (let i = 0; i < rate * 16; i += 1) {
    const t = i / rate;
    const wave = amplitude * Math.sin(2 * Math.PI * wheelHz * t);
    samples.push({ tMs: t * 1000, ax: 0, ay: 0, az: wave, gx: 0, gy: 0, gz: 9.81 });
  }
  return {
    samples,
    gpsSpeedsKmh: Array.from({ length: 16 }, () => 65),
    motionGranted: true,
    gpsAvailable: true,
  };
}

export function gpsFailRecording() {
  return {
    samples: [],
    gpsSpeedsKmh: [],
    motionGranted: true,
    gpsAvailable: false,
  };
}

export function completeRecordings() {
  return {
    driver: toneRecording(0.45),
    frontPassenger: toneRecording(0.08),
    rearLeft: toneRecording(0.08),
    rearRight: toneRecording(0.08),
  };
}
```

Create `src/app.js`:

```js
import { parseTyreSize } from "./tyre.js";
import { createSession, SEATS } from "./session.js";
import { completeRecordings, gpsFailRecording } from "./fixtures.js";

const fixture = new URLSearchParams(location.search).get("fixture");
const screens = ["start", "tyre", "seat", "findings"];
let session = null;
let seatIndex = 0;
let motionGranted = false;
let latestSpeedKmh = null;
let gpsAvailable = false;
let watchId = null;

function show(name) {
  for (const screen of screens) {
    document.getElementById(screen).hidden = screen !== name;
  }
}

function renderFindings(result) {
  document.getElementById("findings-title").textContent = result.usable
    ? (result.abnormal ? "Vibration looks abnormal" : "No clear repeating shake")
    : "This run cannot be scored";
  document.getElementById("sample-note").hidden = !fixture;
  const list = document.getElementById("findings-list");
  list.replaceChildren();
  for (const finding of result.findings) {
    const item = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = finding.title;
    const detail = document.createElement("p");
    detail.textContent = finding.detail;
    item.append(title, detail);
    list.append(item);
  }
  show("findings");
}

function currentSeat() {
  return SEATS[seatIndex];
}

function showSeat() {
  document.getElementById("seat-title").textContent = `${currentSeat().label} seat`;
  document.getElementById("seat-status").textContent = fixture
    ? "Sample recording ready."
    : "Waiting for steady GPS speed.";
  show("seat");
}

async function requestMotion() {
  if (typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function") {
    const state = await DeviceMotionEvent.requestPermission();
    motionGranted = state === "granted";
    return;
  }
  motionGranted = typeof DeviceMotionEvent !== "undefined";
}

function startGps() {
  if (!navigator.geolocation) {
    gpsAvailable = false;
    return;
  }
  watchId = navigator.geolocation.watchPosition((position) => {
    gpsAvailable = true;
    latestSpeedKmh = position.coords.speed == null ? null : position.coords.speed * 3.6;
    document.getElementById("seat-speed").textContent = latestSpeedKmh == null
      ? "GPS speed: —"
      : `GPS speed: ${latestSpeedKmh.toFixed(0)} km/h`;
  }, () => {
    gpsAvailable = false;
  }, { enableHighAccuracy: true, maximumAge: 0 });
}

function recordLiveSeat() {
  return new Promise((resolve) => {
    const samples = [];
    const gpsSpeedsKmh = [];
    const started = performance.now();
    const onMotion = (event) => {
      const linear = event.acceleration;
      const gravity = event.accelerationIncludingGravity;
      if (!linear || !gravity) return;
      samples.push({
        tMs: performance.now(),
        ax: linear.x ?? 0,
        ay: linear.y ?? 0,
        az: linear.z ?? 0,
        gx: gravity.x ?? 0,
        gy: gravity.y ?? 0,
        gz: gravity.z ?? 0,
      });
      if (latestSpeedKmh != null) gpsSpeedsKmh.push(latestSpeedKmh);
    };
    window.addEventListener("devicemotion", onMotion);
    const timer = setInterval(() => {
      const elapsed = (performance.now() - started) / 1000;
      document.getElementById("seat-status").textContent = `Recording ${Math.min(20, Math.floor(elapsed))} of 20 seconds.`;
      if (elapsed >= 20) {
        clearInterval(timer);
        window.removeEventListener("devicemotion", onMotion);
        resolve({
          samples,
          gpsSpeedsKmh,
          motionGranted,
          gpsAvailable: gpsAvailable && gpsSpeedsKmh.length > 0,
        });
      }
    }, 250);
  });
}

async function waitForSteadySpeed() {
  document.getElementById("seat-status").textContent = "Waiting for steady GPS speed.";
  const started = performance.now();
  while (performance.now() - started < 60000) {
    if (latestSpeedKmh != null && latestSpeedKmh >= 50 && latestSpeedKmh <= 80) {
      const holdStart = performance.now();
      const anchor = latestSpeedKmh;
      let steady = true;
      while (performance.now() - holdStart < 3000) {
        await new Promise((resolve) => setTimeout(resolve, 200));
        if (latestSpeedKmh == null || Math.abs(latestSpeedKmh - anchor) > 5 || latestSpeedKmh < 50 || latestSpeedKmh > 80) {
          steady = false;
          break;
        }
      }
      if (steady) return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return false;
}

async function recordCurrentSeat() {
  let recording;
  if (fixture === "gps-fail") {
    recording = gpsFailRecording();
  } else if (fixture === "complete") {
    recording = completeRecordings()[currentSeat().id];
  } else {
    await requestMotion();
    if (!motionGranted) {
      recording = { samples: [], gpsSpeedsKmh: [], motionGranted: false, gpsAvailable };
    } else {
      const steady = await waitForSteadySpeed();
      recording = steady
        ? await recordLiveSeat()
        : { samples: [], gpsSpeedsKmh: latestSpeedKmh == null ? [] : [latestSpeedKmh], motionGranted, gpsAvailable: false };
    }
  }

  const stored = session.addSeat(currentSeat().id, recording);
  if (!stored.usable) {
    renderFindings(session.result());
    return;
  }
  seatIndex += 1;
  if (seatIndex >= SEATS.length) {
    renderFindings(session.result());
    return;
  }
  showSeat();
}

document.getElementById("start-button").addEventListener("click", () => show("tyre"));
document.getElementById("tyre-button").addEventListener("click", () => {
  const value = document.getElementById("tyre-size").value;
  try {
    parseTyreSize(value);
    document.getElementById("tyre-error").textContent = "";
    session = createSession(value);
    seatIndex = 0;
    if (!fixture) startGps();
    showSeat();
  } catch (error) {
    document.getElementById("tyre-error").textContent = error.message;
  }
});
document.getElementById("seat-button").addEventListener("click", () => {
  recordCurrentSeat();
});
document.getElementById("again-button").addEventListener("click", () => {
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  location.href = location.pathname;
});
```

If live GPS never becomes steady, `gpsAvailable: false` makes the seat unusable with `GPS is required`. That matches GPS-only speed and avoids a typed fallback.

- [ ] **Step 3: Update the README**

Replace `README.md` with:

```md
# Seat harmonics check

Phone web check that records cabin vibration on four seats and reports harmonic screening findings.

It does not diagnose a tyre bubble.

## Run

Serve this folder over HTTPS or localhost, then open it on a phone.

```bash
python3 -m http.server 8000
```

## Test

```bash
npm test
```

Screen walkthroughs without a car:

- `/?fixture=gps-fail`
- `/?fixture=complete`
```

- [ ] **Step 4: Run the unit tests**

Run: `npm test`
Expected: all tests pass

- [ ] **Step 5: Commit**

```bash
git add index.html styles.css src/fixtures.js src/app.js README.md
git commit -m "feat: add four-seat recording screens"
```

---

### Task 7: Screen walkthrough

**Files:**
- Modify: none unless a screen defect appears

**Interfaces:**
- Consumes: the running page from Task 6
- Produces: verified screens for tyre size, failed GPS, and a completed four-seat result

- [ ] **Step 1: Serve the app**

Run: `python3 -m http.server 8000`
Expected: the start screen loads at `http://127.0.0.1:8000`

- [ ] **Step 2: Walk the tyre-size screen**

Open `http://127.0.0.1:8000`, press Start, submit an empty size, and confirm the error `Enter a tyre size such as 205/55R16`. Enter `205/55R16` and confirm the driver seat screen.

- [ ] **Step 3: Walk the failed GPS run**

Open `http://127.0.0.1:8000/?fixture=gps-fail`, complete tyre size, and confirm the findings say the run cannot be scored and do not call the car healthy.

- [ ] **Step 4: Walk the completed run**

Open `http://127.0.0.1:8000/?fixture=complete`, complete tyre size, and confirm four seat steps finish on findings that include sample data, wheel-speed shake, and the loudest seat.

- [ ] **Step 5: Commit any fix found in the walkthrough**

```bash
git add index.html styles.css src/app.js src/fixtures.js
git commit -m "fix: correct seat check screen flow"
```

Skip this commit if the walkthrough found nothing to change.
