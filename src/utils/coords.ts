// Pure: read a pair of coordinates the way Google Maps writes them.
//   33°31′20″N, 5°06′42″W      degrees, minutes, seconds (the ′ ″ are the real prime marks; ' " work too)
//   33°31.333′N 5°06.7′W       degrees and decimal minutes
//   33.5222, -5.1117           decimal degrees (what a right-click on the map copies)
//   33.5222°N, 5.1117°W        decimal with hemisphere letters
// With hemisphere letters the order does not matter; without them the first number is the latitude.

export interface LatLon {
  lat: number;
  lon: number;
}

const PART =
  /([NSEW])?\s*(-?\d+(?:\.\d+)?)\s*°?\s*(?:(\d+(?:\.\d+)?)\s*'\s*)?(?:(\d+(?:\.\d+)?)\s*"\s*)?\s*([NSEW])?/gi;

const round5 = (n: number) => Math.round(n * 1e5) / 1e5; // about a metre

export function parseCoords(input: string | null | undefined): LatLon | null {
  if (!input) return null;
  const s = input
    .trim()
    .replace(/[′’‘´`]/g, "'")
    .replace(/[″”“]/g, '"')
    .replace(/''/g, '"')
    .replace(/[º˚]/g, '°');
  if (!s) return null;

  const parts: { value: number; axis: 'lat' | 'lon' | null }[] = [];
  let rest = s;
  for (const m of s.matchAll(PART)) {
    if (!m[2]) continue;
    rest = rest.replace(m[0], ' ');
    const lead = m[1]?.toUpperCase();
    const trail = m[5]?.toUpperCase();
    if (lead && trail) return null; // "N 33° N"
    const hemi = lead || trail || '';
    const deg = Number(m[2]);
    const min = m[3] === undefined ? 0 : Number(m[3]);
    const sec = m[4] === undefined ? 0 : Number(m[4]);
    if (min >= 60 || sec >= 60) return null;
    if (hemi && deg < 0) return null; // "-33°S" is contradictory
    if ((min || sec) && !Number.isInteger(deg)) return null; // minutes only after whole degrees
    const abs = Math.abs(deg) + min / 60 + sec / 3600;
    const neg = deg < 0 || Object.is(deg, -0) || hemi === 'S' || hemi === 'W';
    parts.push({ value: neg ? -abs : abs, axis: hemi ? (hemi === 'N' || hemi === 'S' ? 'lat' : 'lon') : null });
  }
  if (parts.length !== 2) return null;
  if (rest.replace(/[\s,;/]/g, '') !== '') return null; // something else was in there

  const [a, b] = parts;
  let lat: number;
  let lon: number;
  if (a.axis && b.axis) {
    if (a.axis === b.axis) return null;
    [lat, lon] = a.axis === 'lat' ? [a.value, b.value] : [b.value, a.value];
  } else if (!a.axis && !b.axis) {
    [lat, lon] = [a.value, b.value];
  } else {
    return null; // one letter only: ambiguous
  }
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return null;
  return { lat: round5(lat), lon: round5(lon) };
}
