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
