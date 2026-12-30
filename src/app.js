import { parseTyreSize } from "./tyre.js?v=3";
import { createSession, SEATS } from "./session.js?v=3";
import { completeRecordings, gpsFailRecording } from "./fixtures.js?v=3";
import { drawSeatBars, drawSpectra } from "./chart.js?v=3";
import { buildCsv, downloadCsv } from "./export.js?v=3";

const SEAT_COLORS = {
  driver: "#1c1c1c",
  frontPassenger: "#2f5d3a",
  rearLeft: "#8a4b2f",
  rearRight: "#2f4f7a",
};

const fixture = new URLSearchParams(location.search).get("fixture");
const screens = ["start", "tyre", "seat", "findings"];
let session = null;
let latestResult = null;
let seatIndex = 0;
let motionGranted = false;
let latestSpeedKmh = null;
let gpsAvailable = false;
let gpsState = "idle";
let watchId = null;

function show(name) {
  for (const screen of screens) {
    document.getElementById(screen).hidden = screen !== name;
  }
}

function renderFindings(result) {
  latestResult = result;
  document.getElementById("findings-title").textContent = result.usable
    ? (result.abnormal ? "Vibration looks abnormal" : "No clear repeating shake")
    : "This run cannot be scored";
  document.getElementById("sample-note").hidden = !fixture;
  const graphs = document.getElementById("graphs");
  graphs.hidden = !result.graph;
  if (result.graph) {
    drawSeatBars(document.getElementById("seat-bars"), result.graph.seats);
    drawSpectra(document.getElementById("spectrum-lines"), result.graph.seats);
    const legend = document.getElementById("spectrum-legend");
    legend.replaceChildren();
    for (const seat of result.graph.seats) {
      const item = document.createElement("li");
      const swatch = document.createElement("span");
      swatch.style.background = SEAT_COLORS[seat.id];
      item.append(swatch, document.createTextNode(seat.label));
      legend.append(item);
    }
  }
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

function setGpsMessage(message) {
  const startStatus = document.getElementById("start-gps-status");
  const seatStatus = document.getElementById("gps-status");
  if (startStatus) startStatus.textContent = message;
  if (seatStatus) seatStatus.textContent = message;
}

function startGps() {
  if (!navigator.geolocation) {
    gpsAvailable = false;
    gpsState = "unavailable";
    setGpsMessage("This phone browser cannot share GPS location.");
    return;
  }
  if (watchId != null) return;
  gpsState = "requesting";
  setGpsMessage("Asking this phone for GPS access.");
  watchId = navigator.geolocation.watchPosition((position) => {
    gpsAvailable = true;
    gpsState = "granted";
    latestSpeedKmh = position.coords.speed == null ? null : position.coords.speed * 3.6;
    document.getElementById("seat-speed").textContent = latestSpeedKmh == null
      ? "GPS speed: —"
      : `GPS speed: ${latestSpeedKmh.toFixed(0)} km/h`;
    setGpsMessage(latestSpeedKmh == null
      ? "GPS access granted. Speed is not available yet. The check needs the phone to be moving."
      : "GPS access granted.");
  }, (error) => {
    gpsAvailable = false;
    gpsState = error.code === 1 ? "denied" : "failed";
    setGpsMessage(error.code === 1
      ? "GPS access was denied. Allow location for this site, then start again."
      : "GPS location could not be read. Turn on location and try again.");
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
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
  const button = document.getElementById("seat-button");
  button.disabled = true;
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
  button.disabled = false;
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

document.getElementById("start-button").addEventListener("click", () => {
  if (!fixture) startGps();
  show("tyre");
});
document.getElementById("tyre-button").addEventListener("click", () => {
  const value = document.getElementById("tyre-size").value;
  try {
    parseTyreSize(value);
    document.getElementById("tyre-error").textContent = "";
    session = createSession(value);
    seatIndex = 0;
    if (!fixture) startGps();
    showSeat();
    if (!fixture && gpsState === "denied") {
      document.getElementById("seat-status").textContent = "GPS access is required before recording.";
    }
  } catch (error) {
    document.getElementById("tyre-error").textContent = error.message;
  }
});
document.getElementById("seat-button").addEventListener("click", () => {
  recordCurrentSeat();
});
document.getElementById("export-button").addEventListener("click", () => {
  if (!latestResult) return;
  const recordedAt = new Date().toISOString();
  const csv = buildCsv(latestResult, { recordedAt, sampleData: Boolean(fixture) });
  const stamp = recordedAt.replaceAll(":", "").replaceAll(".", "");
  downloadCsv(csv, `seat-harmonics-${stamp}.csv`);
});
document.getElementById("again-button").addEventListener("click", () => {
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  location.href = location.pathname;
});
