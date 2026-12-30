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
        wheelHz,
        medianSpeedKmh: gate.medianSpeedKmh,
        sampleRateHz: gate.sampleRateHz,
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
        wheelHz: null,
        medianSpeedKmh: null,
        sampleRateHz: null,
      });
      const recorded = SEATS.map((seat) => seats.get(seat.id)).filter(Boolean);
      const exportData = {
        tyreSize: tyreSizeText.trim(),
        circumferenceM: circumference,
        seats: recorded,
      };
      const result = classifyRun(ordered);
      if (!result.usable) return { ...result, graph: null, export: exportData };
      return {
        ...result,
        graph: {
          seats: ordered.map((seat) => ({
            id: seat.id,
            label: seat.label,
            wheelHz: seat.wheelHz,
            oneX: seat.analysis.oneX,
            spectrum: seat.analysis.spectrum,
          })),
        },
        export: exportData,
      };
    },
  };
}
