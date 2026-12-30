const COLUMNS = [
  "record_type",
  "recorded_at",
  "sample_data",
  "tyre_size",
  "circumference_m",
  "run_usable",
  "run_abnormal",
  "findings",
  "seat",
  "seat_usable",
  "seat_reason",
  "median_speed_kmh",
  "sample_rate_hz",
  "wheel_hz",
  "one_x_level",
  "two_x_level",
  "strongest_hz",
  "strongest_level",
  "median_outside",
  "one_x_stands_out",
  "two_x_stands_out",
  "not_tied_stands_out",
  "frequency_hz",
  "vibration_level",
];

function cell(value) {
  if (value == null) return "";
  const text = String(value);
  if (/[",\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

function row(values) {
  return COLUMNS.map((column) => cell(values[column])).join(",");
}

export function buildCsv(result, { recordedAt, sampleData }) {
  const lines = [COLUMNS.join(",")];
  const findings = result.findings.map((finding) => finding.title).join("; ");
  const base = {
    recorded_at: recordedAt,
    sample_data: sampleData ? "yes" : "no",
    tyre_size: result.export.tyreSize,
    circumference_m: result.export.circumferenceM,
    run_usable: result.usable ? "yes" : "no",
    run_abnormal: result.abnormal ? "yes" : "no",
    findings,
  };

  for (const seat of result.export.seats) {
    const analysis = seat.analysis;
    lines.push(row({
      ...base,
      record_type: "summary",
      seat: seat.label,
      seat_usable: seat.usable ? "yes" : "no",
      seat_reason: seat.reason,
      median_speed_kmh: seat.medianSpeedKmh,
      sample_rate_hz: seat.sampleRateHz,
      wheel_hz: seat.wheelHz,
      one_x_level: analysis?.oneX,
      two_x_level: analysis?.twoX,
      strongest_hz: analysis?.strongestHz,
      strongest_level: analysis?.strongestLevel,
      median_outside: analysis?.medianOutside,
      one_x_stands_out: analysis ? (analysis.oneXStandsOut ? "yes" : "no") : "",
      two_x_stands_out: analysis ? (analysis.twoXStandsOut ? "yes" : "no") : "",
      not_tied_stands_out: analysis ? (analysis.notTiedStandsOut ? "yes" : "no") : "",
    }));
  }

  for (const seat of result.export.seats) {
    if (!seat.analysis?.spectrum) continue;
    for (const point of seat.analysis.spectrum) {
      lines.push(row({
        ...base,
        record_type: "spectrum",
        seat: seat.label,
        seat_usable: "yes",
        wheel_hz: seat.wheelHz,
        frequency_hz: point.hz,
        vibration_level: point.level,
      }));
    }
  }

  return `${lines.join("\n")}\n`;
}

export function downloadCsv(csv, filename) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
