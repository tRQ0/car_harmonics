const EARTH_KM = 6371;

function toRad(degrees) {
  return degrees * Math.PI / 180;
}

export function distanceKm(from, to) {
  const dLat = toRad(to.latitude - from.latitude);
  const dLon = toRad(to.longitude - from.longitude);
  const lat1 = toRad(from.latitude);
  const lat2 = toRad(to.latitude);
  const half = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return EARTH_KM * 2 * Math.atan2(Math.sqrt(half), Math.sqrt(1 - half));
}

export function speedKmhFromFixes(previous, current) {
  if (!previous || !current) return null;
  const hours = (current.timestamp - previous.timestamp) / 3600000;
  if (!(hours > 0) || hours > 5 / 3600) return null;
  const speed = distanceKm(previous, current) / hours;
  if (!Number.isFinite(speed) || speed > 200) return null;
  return speed;
}

export function readGpsSpeedKmh(previous, position) {
  const reported = position.coords?.speed;
  if (typeof reported === "number" && Number.isFinite(reported) && reported >= 0) {
    return reported * 3.6;
  }
  return speedKmhFromFixes(previous, {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    timestamp: position.timestamp,
  });
}
