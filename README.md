# Seat harmonics check

Phone web check that records cabin vibration on four seats and reports harmonic screening findings.

It does not diagnose a tyre bubble.

## Run

Serve this folder over HTTPS or localhost, then open it on a phone.

```bash
python3 -m http.server 8000
```

## Test

```bash
npm test
```

Screen walkthroughs without a car:

- `/?fixture=gps-fail`
- `/?fixture=complete`
