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
    const rightValue = series[index + 1] ?? series[index];
    values.push(series[index] + (rightValue - series[index]) * mix);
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
  const spectrum = [];
  for (let i = 0; i < magnitudes.length; i += 1) {
    const hz = i * rate / size;
    if (hz < 2 || hz > measurableLimitHz) continue;
    spectrum.push({ hz, level: magnitudes[i] });
  }
  const medianOutside = median(outside);
  const threshold = medianOutside * 3;
  const standsOut = (level) => medianOutside > 0 && level >= threshold && level >= strongestLevel * 0.5;
  const oneXStandsOut = standsOut(oneX);
  const twoXStandsOut = standsOut(twoX);
  const notTiedStandsOut = standsOut(strongestLevel)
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
    spectrum,
  };
}
