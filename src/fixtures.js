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
