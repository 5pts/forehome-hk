import data from "@/data/mtr_stations.json";

export interface MtrLine {
  code: string;
  name: string;
  color: string;
}

export interface MtrStation {
  id: string;
  nameEn: string;
  latitude: number;
  longitude: number;
  lineCodes: string[];
  lines: MtrLine[];
  accessPointCount: number;
}

interface MtrBundle {
  source: {
    stationNamesAndLines: string;
    coordinates: string;
    generatedAt: string;
  };
  stations: MtrStation[];
}

const bundle = data as unknown as MtrBundle;

/** 97 current heavy-rail MTR stations, bundled locally — no runtime API. */
export const mtrStations: MtrStation[] = bundle.stations;

export const MTR_SOURCES = {
  namesAndLines: "MTR Corporation Limited via DATA.GOV.HK (mtr_lines_and_stations.csv)",
  coordinates: "Lands Department Geo-Community Database (iGeoCom) station access points",
};

const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle (straight-line) distance in metres. */
export function haversine(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export interface NearestStation {
  station: MtrStation;
  /** Straight-line metres — not a walking distance. */
  metres: number;
}

export function nearestStation(lat: number, lng: number): NearestStation | null {
  let best: MtrStation | null = null;
  let bestD = Infinity;
  for (const s of mtrStations) {
    const d = haversine(lat, lng, s.latitude, s.longitude);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best ? { station: best, metres: bestD } : null;
}

export function formatMetres(m: number): string {
  if (m < 950) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(1)} km`;
}

/** e.g. "Nearest MTR · Tai Wai · 620 m straight-line" */
export function nearestStationLabel(n: NearestStation): string {
  return `Nearest MTR · ${n.station.nameEn} · ${formatMetres(n.metres)} straight-line`;
}

export function primaryColor(s: MtrStation): string {
  return s.lines[0]?.color ?? "#12372A";
}

export function secondaryColor(s: MtrStation): string | null {
  return s.lines.length > 1 ? (s.lines[1]?.color ?? null) : null;
}

/** Small white disc with line-colour ring (and an interchange core). */
export function stationSvg(s: MtrStation, size = 14): string {
  const ring = primaryColor(s);
  const core = secondaryColor(s);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true" focusable="false">`,
    `<circle cx="8" cy="8" r="6.2" fill="#FFFFFF" stroke="${ring}" stroke-width="3"/>`,
    core ? `<circle cx="8" cy="8" r="2.6" fill="${core}"/>` : "",
    `</svg>`,
  ].join("");
}

