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
