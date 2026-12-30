# Seat harmonics check

## Purpose

A phone web app screens a car for repeating vibration that cabin harmonics can show. One phone is moved across four seats. The result says whether the run looks abnormal and which seat was strongest.

The app does not diagnose a tyre bubble, and it does not name a confirmed fault. Harmonics can show a wheel-speed shake, a twice-per-wheel shake, a louder seat, a strong shake that is not tied to wheel speed, or no clear repeating shake. Each finding is a screening hint.

A visible sidewall bubble means the tyre should not be driven. This check is not a substitute for looking at the tyre.

## Flow

1. The user enters a tyre size such as `205/55R16`.
2. The phone lies flat on one seat at a time, in this order: driver, front passenger, rear left, rear right.
3. The driver holds a steady speed. A seat recording lasts 20 seconds and starts only after GPS speed is steady.
4. After all four seats are recorded, the app shows the harmonic findings.

A passenger should run the phone. The driver watches the road.

## Speed and wheel frequency

Speed comes from the phone GPS only. There is no typed speed.

Tyre size is required because wheel frequency is road speed divided by tyre circumference.

For a size `width/aspect R rim`:

- sidewall height mm = `width * aspect / 100`
- overall diameter mm = `rim * 25.4 + 2 * sidewall height`
- circumference m = `pi * overall diameter / 1000`

Wheel frequency Hz = `(speed km/h / 3.6) / circumference m`.

A seat recording is usable only when:

- motion permission and GPS are available
- the phone stays flat: the median gravity direction stays within 25 degrees of the starting direction, and fewer than 5 percent of samples jump by more than 4 m/s² from the previous sample
- median GPS speed is between 50 and 80 km/h
- GPS speed stays within 5 km/h of that median for the recording
- at least 15 seconds of motion samples were captured, at a measured rate of at least 40 samples per second

If GPS is lost, speed wanders, permission is denied, or a seat is missing, that run is unusable. An unusable run is not scored as healthy.

## Analysis

Each usable seat recording is resampled onto an even time grid. Gravity is removed. The analyser builds a frequency spectrum from the motion samples.

For each seat it measures vibration strength near:

- 1x wheel frequency, once per wheel turn
- 2x wheel frequency, twice per wheel turn

The 1x window is the expected wheel frequency plus or minus 12 percent. The 2x window is twice the expected wheel frequency plus or minus 12 percent. A peak stands out when the strongest level inside its window is at least 3 times the median level of the spectrum from 2 Hz up to the measurable limit, excluding the 1x and 2x windows.

Findings:

- **Wheel-speed shake.** A peak near 1x wheel frequency stands out from the nearby spectrum on at least one seat. This can come from imbalance, runout, tyre uniformity, a flat spot, or another wheel or tyre problem.
- **Twice-per-wheel shake.** A peak near 2x wheel frequency stands out. This can come from an out-of-round tyre or wheel.
- **Loudest seat.** The seat with the strongest wheel-speed shake. A seat counts as clearly louder when its wheel-speed strength is at least 1.8 times the median of the other three seats. Cabin structure couples vibration, so the loudest seat is a hint about that corner.
- **Not tied to wheel speed.** The strongest level from 2 Hz up to the measurable limit sits outside the 1x and 2x windows, and that level is at least 3 times the median spectrum level outside those windows. This can come from the engine, exhaust, or road surface. The app does not name the part.
- **No clear repeating shake.** No peak stands out. This does not prove the car is healthy.

The run is abnormal if wheel-speed shake, twice-per-wheel shake, a clearly louder seat, or a strong shake not tied to wheel speed is present.

If all four seats show a similar wheel-speed shake, the app reports the wheel-speed shake and does not claim a single corner.

On phones whose motion samples arrive near 60 times a second, the measurable band stops near 30 Hz. The 50 to 80 km/h window keeps 1x and 2x wheel frequency inside that band for ordinary passenger tyres.

## App structure

The app is a phone web page. Tyre size, GPS, and motion stay on the phone. Nothing is uploaded.

Screens:

1. Start and safety note
2. Tyre size
3. Seat recording, one seat at a time, with GPS speed and a flat-phone check
4. Findings

Units:

- Tyre size parser and circumference
- GPS speed watcher
- Motion recorder
- Seat session
- Spectrum analyser
- Finding rules
- Screen flow

The finding rules receive numbers and return findings. They do not read the sensors themselves.

## Testing

Automated checks feed known shake patterns into the analyser and confirm each finding, including an unusable run.

The phone screens are walked through for tyre size, a failed GPS run, and a completed four-seat result.

A real road test is left to the user. This machine cannot drive the car.

## Out of scope

- Naming a bubble, imbalance, or any other fault as confirmed
- Typed speed
- Four phones recording together
- Account, upload, or stored history across devices
