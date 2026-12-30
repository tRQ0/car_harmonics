const SEAT_COLORS = {
  driver: "#1c1c1c",
  frontPassenger: "#2f5d3a",
  rearLeft: "#8a4b2f",
  rearRight: "#2f4f7a",
};

function fitCanvas(canvas) {
  const width = canvas.clientWidth || 320;
  const height = canvas.clientHeight || 220;
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  context.setTransform(scale, 0, 0, scale, 0, 0);
  return { context, width, height };
}

function drawAxes(context, plot, xLabel, yLabel) {
  context.strokeStyle = "#1c1c1c";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(plot.left, plot.top);
  context.lineTo(plot.left, plot.bottom);
  context.lineTo(plot.right, plot.bottom);
  context.stroke();
  context.fillStyle = "#1c1c1c";
  context.font = "12px Georgia, serif";
  context.fillText(xLabel, plot.left, plot.bottom + 28);
  context.save();
  context.translate(12, plot.bottom);
  context.rotate(-Math.PI / 2);
  context.fillText(yLabel, 0, 0);
  context.restore();
}

export function drawSeatBars(canvas, seats) {
  const { context, width, height } = fitCanvas(canvas);
  context.clearRect(0, 0, width, height);
  const plot = { left: 42, top: 16, right: width - 12, bottom: height - 42 };
  drawAxes(context, plot, "Seat", "Wheel-speed strength");
  const max = Math.max(...seats.map((seat) => seat.oneX), 0.000001);
  const slot = (plot.right - plot.left) / seats.length;
  seats.forEach((seat, index) => {
    const barWidth = slot * 0.55;
    const x = plot.left + slot * index + (slot - barWidth) / 2;
    const barHeight = (seat.oneX / max) * (plot.bottom - plot.top);
    context.fillStyle = SEAT_COLORS[seat.id] ?? "#1c1c1c";
    context.fillRect(x, plot.bottom - barHeight, barWidth, barHeight);
    context.fillStyle = "#1c1c1c";
    context.font = "11px Georgia, serif";
    const shortLabel = { driver: "Driver", frontPassenger: "Front", rearLeft: "Rear L", rearRight: "Rear R" }[seat.id] ?? seat.label;
    const labelWidth = context.measureText(shortLabel).width;
    context.fillText(shortLabel, x + (barWidth - labelWidth) / 2, plot.bottom + 16);
  });
}

export function drawSpectra(canvas, seats) {
  const { context, width, height } = fitCanvas(canvas);
  context.clearRect(0, 0, width, height);
  const plot = { left: 42, top: 16, right: width - 12, bottom: height - 42 };
  drawAxes(context, plot, "Frequency (Hz)", "Vibration level");
  const points = seats.flatMap((seat) => seat.spectrum);
  const maxHz = Math.max(...points.map((point) => point.hz), 1);
  const maxLevel = Math.max(...points.map((point) => point.level), 0.000001);
  const xFor = (hz) => plot.left + (hz / maxHz) * (plot.right - plot.left);
  const yFor = (level) => plot.bottom - (level / maxLevel) * (plot.bottom - plot.top);

  const wheelHz = seats.reduce((sum, seat) => sum + seat.wheelHz, 0) / seats.length;
  context.setLineDash([4, 4]);
  context.strokeStyle = "#6b6258";
  for (const mark of [wheelHz, wheelHz * 2]) {
    if (mark > maxHz) continue;
    context.beginPath();
    context.moveTo(xFor(mark), plot.top);
    context.lineTo(xFor(mark), plot.bottom);
    context.stroke();
  }
  context.setLineDash([]);

  context.fillStyle = "#1c1c1c";
  context.font = "11px Georgia, serif";
  context.fillText("0", plot.left - 8, plot.bottom + 14);
  context.fillText(maxHz.toFixed(0), plot.right - 12, plot.bottom + 14);

  for (const seat of seats) {
    context.strokeStyle = SEAT_COLORS[seat.id] ?? "#1c1c1c";
    context.lineWidth = 1.5;
    context.beginPath();
    seat.spectrum.forEach((point, index) => {
      const x = xFor(point.hz);
      const y = yFor(point.level);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.stroke();
  }
}
