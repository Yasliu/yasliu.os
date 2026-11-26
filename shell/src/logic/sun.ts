/**
 * Where the sun is straight overhead, for the globe's day/night line. Low-precision astronomy (about a degree),
 * which is plenty for a picture. A point on the globe is in daylight when it is within 90 degrees of this one.
 */
const rad = Math.PI / 180;

export function subsolar(date: Date): { lat: number; lon: number } {
  const day = (date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 0)) / 86400000; // day of the year, fractional
  const g = (357.5291 + 0.98560028 * (day - 1)) * rad; // mean anomaly
  const decl = Math.asin(Math.sin(23.44 * rad) * Math.sin(((280.46 + 0.9856474 * (day - 1)) + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad)) / rad;
  // equation of time, in minutes
  const b = ((360 / 365) * (day - 81)) * rad;
  const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  let lon = -15 * (utcHours - 12 + eot / 60);
  lon = ((lon + 540) % 360) - 180;
  return { lat: decl, lon };
}

/** Cosine of the angular distance from the subsolar point: > 0 is day, < 0 is night. */
export function daylight(lat: number, lon: number, sun: { lat: number; lon: number }): number {
  return Math.sin(lat * rad) * Math.sin(sun.lat * rad) + Math.cos(lat * rad) * Math.cos(sun.lat * rad) * Math.cos((lon - sun.lon) * rad);
}
