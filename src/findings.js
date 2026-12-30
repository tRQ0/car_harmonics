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
