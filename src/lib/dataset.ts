/**
 * ForeHome data layer.
 *
 * Historical NON-RENTAL sale transactions (2020-03-10 → 2023-03-10), produced
 * by `scripts/build-data.mjs` into static assets under /data. Nothing here is
 * bundled into the initial JS chunk: manifest, search indexes and district
 * chunks are fetched on demand.
 */

/* ---------- types ---------- */

export interface ListingImage {
  url: string;
  pageUrl: string;
  title: string;
  description: string;
  author: string;
  license: string;
  licenseUrl: string;
  match: "estate" | "district" | string;
  source: string;
}

export interface Valuation {
  priceLow: number;
  pricePoint: number;
  priceHigh: number;
  expectedAnnualChangePct: number;
}

export interface Listing {
  id: string;
  date: string;
  dateISO: string;
  address: string;
  /** First address segment — the estate/building name. */
  estate: string;
  price: number;
  area: number;
  unitRate: number;
  district: string;
  tower: string;
  flat: string;
  phase: string;
  block: string;
  floor: string;
  publicHousing: boolean;
  lat: number;
  lng: number;
  /** False when no validated coordinate exists — never plotted. */
  mapped: boolean;
  /** Precomputed nearest MTR station index into the bundled station list. */
  stationIdx: number;
  stationM: number;
  image?: ListingImage;
  valuation?: Valuation;
  /** Set on estate-summary markers only (map roll-ups). */
  summaryCount?: number;
}

export interface DistrictSummary {
  name: string;
  slug: string;
  count: number;
  medianPrice: number;
  medianArea: number;
  medianUnitRate: number;
  lat: number;
  lng: number;
}

export interface Manifest {
  source: string;
  sourceRows: number;
  duplicateRowsRemoved: number;
  sourceTransactionRows: number;
  repeatSalesCollapsed: number;
  homes: number;
  /** Alias of `homes`, kept for backwards compatibility. */
  transactions: number;
  estateCount: number;
  uniqueAddresses: number;
  districtCount: number;
  privateRows: number;
  publicRows: number;
  dateMin: string;
  dateMax: string;
  medianPrice: number;
  medianUnitRate: number;
  geo: {
    bbox: { latMin: number; latMax: number; lngMin: number; lngMax: number };
    outOfBoundsRows: number;
    unmappableRows: number;
    estatesWithoutRepresentative: number;
    overrides: { estate: string; lat: number; lng: number; district: string; note: string }[];
    note: string;
  };
  stationNote: string;
  datasetNote: string;
  districts: DistrictSummary[];
}

export interface EstateSummary {
  name: string;
  districtIndex: number;
  count: number;
  medianPrice: number;
  medianArea: number;
  medianUnitRate: number;
  lat: number;
  lng: number;
  latestDate: string;
  needsReview: boolean;
  latestPrice: number;
  stationIdx: number;
  stationM: number;
  addressCount: number;

}

export interface AddressEntry {
  address: string;
  districtIndex: number;
  count: number;
}

/* ---------- fetch helpers ---------- */

const BASE = "/data";

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  return (await res.json()) as T;
}

function once<T>(fn: () => Promise<T>): () => Promise<T> {
  let p: Promise<T> | null = null;
  return () => {
    if (!p) p = fn().catch((e) => ((p = null), Promise.reject(e)));
    return p;
  };
}

export const loadManifest = once(() => getJson<Manifest>(`${BASE}/manifest.json`));

export const loadEstates = once(async () => {
  const raw = await getJson<{ estates: unknown[][] }>(`${BASE}/estates.json`);
  return raw.estates.map(
    (e): EstateSummary => ({
      name: e[0] as string,
      districtIndex: e[1] as number,
      count: e[2] as number,
      medianPrice: e[3] as number,
      medianArea: e[4] as number,
      medianUnitRate: e[5] as number,
      lat: e[6] as number,
      lng: e[7] as number,
      latestDate: e[8] as string,
      needsReview: e[9] === 1,
      latestPrice: (e[10] as number) ?? 0,
      stationIdx: (e[11] as number) ?? -1,
      stationM: (e[12] as number) ?? -1,
      addressCount: (e[13] as number) ?? 0,

    }),
  );
});

export const loadAddresses = once(async () => {
  const raw = await getJson<{ addresses: [string, number, number][] }>(`${BASE}/addresses.json`);
  return raw.addresses.map(
    ([address, districtIndex, count]): AddressEntry => ({ address, districtIndex, count }),
  );
});

type Row = [
  string,
  string,
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

/** "Monterey, Tower 2A, 2/F, Flat A" → tower / block / flat / phase parts. */
function addressParts(address: string) {
  const segs = address.split(",").map((s) => s.trim());
  let tower = "";
  let block = "";
  let flat = "";
  let phase = "";
  for (const s of segs.slice(1)) {
    const t = /^Tower\s+(.+)$/i.exec(s);
    const b = /^Block\s+(.+)$/i.exec(s);
    const f = /^Flat\s+(.+)$/i.exec(s);
    const p = /^Phase\s+(.+)$/i.exec(s);
    if (t) tower = t[1];
    else if (b) block = b[1];
    else if (f) flat = f[1];
    else if (p) phase = p[1];
  }
  return { tower, block, flat, phase };
}

function hydrate(row: Row, districtName: string): Listing {
  const [id, dateISO, address, price, area, floor, pub, lat, lng, mapped, stationIdx, stationM] =
    row;
  const [y, m, d] = dateISO.split("-");
  const { tower, block, flat, phase } = addressParts(address);
  return {
    id,
    dateISO,
    date: `${Number(d)}/${Number(m)}/${y}`,
    address,
    estate: address.split(",")[0].trim(),
    price,
    area,
    unitRate: area ? Math.floor(price / area) : 0,
    district: districtName,
    tower,
    block,
    flat,
    phase,
    floor: String(floor),
    publicHousing: pub === 1,
    lat,
    lng,
    mapped: mapped === 1,
    stationIdx,
    stationM,
  };
}

const chunkCache = new Map<string, Promise<Listing[]>>();

/** Lazily fetch one district chunk (or `_recent`). Cached per session. */
export function loadChunk(slug: string, districtName: string): Promise<Listing[]> {
  let p = chunkCache.get(slug);
  if (!p) {
    p = getJson<{ district: string; rows: Row[] }>(`${BASE}/tx/${slug}.json`)
      .then((data) =>
        data.rows.map((r) => hydrate(r, districtName || (data.district === "_recent" ? "" : data.district))),
      )
      .catch((e) => {
        chunkCache.delete(slug);
        throw e;
      });
    chunkCache.set(slug, p);
  }
  return p;
}

/** Recent transactions across all districts — the default landing scope. */
export async function loadRecent(manifest: Manifest): Promise<Listing[]> {
  const rows = await loadChunk("_recent", "");
  if (rows.some((r) => !r.district)) {
    // `_recent` spans districts; recover the district from the estate index.
    const estates = await loadEstates();
    const byEstate = new Map(estates.map((e) => [e.name, e.districtIndex]));
    return rows.map((r) =>
      r.district
        ? r
        : { ...r, district: manifest.districts[byEstate.get(r.estate) ?? 0]?.name ?? "" },
    );
  }
  return rows;
}

/* ---------- search ---------- */

export const normalizeQuery = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

export interface Suggestion {
  kind: "estate" | "address";
  label: string;
  districtIndex: number;
  count: number;
}

/**
 * Punctuation/space-insensitive prefix-then-substring search across all
 * estates and all full addresses.
 */
export function searchIndex(
  query: string,
  estates: EstateSummary[],
  addresses: AddressEntry[],
  limit = 12,
): Suggestion[] {
  const q = normalizeQuery(query);
  if (q.length < 2) return [];
  const starts: Suggestion[] = [];
  const contains: Suggestion[] = [];

  const push = (list: Suggestion[], s: Suggestion) => {
    if (list.length < limit * 4) list.push(s);
  };

  for (const e of estates) {
    const n = normalizeQuery(e.name);
    if (n.startsWith(q))
      push(starts, { kind: "estate", label: e.name, districtIndex: e.districtIndex, count: e.count });
    else if (n.includes(q))
      push(contains, {
        kind: "estate",
        label: e.name,
        districtIndex: e.districtIndex,
        count: e.count,
      });
  }
  for (const a of addresses) {
    const n = normalizeQuery(a.address);
    if (n.startsWith(q))
      push(starts, {
        kind: "address",
        label: a.address,
        districtIndex: a.districtIndex,
        count: a.count,
      });
    else if (n.includes(q))
      push(contains, {
        kind: "address",
        label: a.address,
        districtIndex: a.districtIndex,
        count: a.count,
      });
  }

  const seen = new Set<string>();
  return [...starts, ...contains]
    .filter((s) => (seen.has(s.label) ? false : (seen.add(s.label), true)))
    .slice(0, limit);
}

/** District indexes that could contain matches for a free-text query. */
export function districtsForQuery(
  query: string,
  estates: EstateSummary[],
  addresses: AddressEntry[],
  max = 6,
): number[] {
  const q = normalizeQuery(query);
  if (q.length < 2) return [];
  const counts = new Map<number, number>();
  const bump = (i: number, n: number) => counts.set(i, (counts.get(i) ?? 0) + n);
  for (const e of estates) if (normalizeQuery(e.name).includes(q)) bump(e.districtIndex, e.count);
  for (const a of addresses)
    if (normalizeQuery(a.address).includes(q)) bump(a.districtIndex, a.count);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([i]) => i);
}

