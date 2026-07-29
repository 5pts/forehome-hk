import bundle from "@/data/forehome_model.json";
import type { Listing, Manifest } from "./dataset";

export type {
  Listing,
  ListingImage,
  Valuation,
  DistrictSummary,
  Manifest,
  EstateSummary,
  AddressEntry,
} from "./dataset";

/** Model metadata + exported prediction grid (bundled; no transaction rows). */
export const meta = bundle.meta as unknown as {
  source: string;
  brand: string;
  coordinateNote: string;
  imageNote: string;
};
export const rawModel = bundle.model;

/* ---------- formatting ---------- */

export function formatPrice(price: number): string {
  return `HK$${(price / 1_000_000).toFixed(2)}M`;
}

export function formatPinPrice(price: number): string {
  const m = price / 1_000_000;
  return `$${m >= 100 ? m.toFixed(0) : m.toFixed(1)}M`;
}

export function formatUnitRate(rate: number): string {
  return `HK$${Math.round(rate).toLocaleString("en-US")}/ft²`;
}

export function formatArea(area: number): string {
  return `${Math.round(area).toLocaleString("en-US")} ft²`;
}

export function formatCount(n: number): string {
  return n.toLocaleString("en-US");
}

export function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function shortDistrict(name: string): string {
  return name
    .replace(/^Kowloon\s+/, "")
    .replace(/^New Territories (East|West)\s+/, "")
    .replace(/^HKIsIand\s+/, "HK Island ")
    .replace(/^HKIsland\s+/, "HK Island ");
}

export function regionOf(name: string): string {
  if (name.startsWith("Kowloon")) return "Kowloon";
  if (
    name.startsWith("New Territories") ||
    /Tuen Mun|Yuen Long|Tsuen Wan|Kwai Tsing|Sai Kung|Tseung Kwan O/.test(name)
  )
    return "New Territories";
  return "Hong Kong Island";
}

export function floorBand(floor: string): "low" | "mid" | "high" | "unknown" {
  const n = Number.parseFloat(floor);
  if (!Number.isFinite(n)) return "unknown";
  if (n <= 10) return "low";
  if (n <= 25) return "mid";
  return "high";
}

/* ---------- filters ---------- */

export type SortKey = "newest" | "oldest" | "price-asc" | "price-desc" | "area-desc" | "rate-asc";

export type Mode = "buy" | "rent";

export interface Filters {
  mode: Mode;
  query: string;
  district: string;
  price: string;
  area: string;
  floor: string;
  publicHousing: string;
  year: string;
  sort: SortKey;
}

export const defaultFilters: Filters = {
  mode: "buy",
  query: "",
  district: "all",
  price: "all",
  area: "all",
  floor: "all",
  publicHousing: "all",
  year: "all",
  sort: "newest",
};

export const priceOptions: { value: string; label: string; min: number; max: number }[] = [
  { value: "all", label: "Any price", min: 0, max: Infinity },
  { value: "0-4", label: "Under HK$4M", min: 0, max: 4_000_000 },
  { value: "4-6", label: "HK$4M – 6M", min: 4_000_000, max: 6_000_000 },
  { value: "6-8", label: "HK$6M – 8M", min: 6_000_000, max: 8_000_000 },
  { value: "8-12", label: "HK$8M – 12M", min: 8_000_000, max: 12_000_000 },
  { value: "12-plus", label: "HK$12M+", min: 12_000_000, max: Infinity },
];

export function priceOptionsFor(_mode: Mode) {
  return priceOptions;
}

export const areaOptions: { value: string; label: string; min: number; max: number }[] = [
  { value: "all", label: "Any area", min: 0, max: Infinity },
  { value: "0-350", label: "Under 350 ft²", min: 0, max: 350 },
  { value: "350-500", label: "350 – 500 ft²", min: 350, max: 500 },
  { value: "500-700", label: "500 – 700 ft²", min: 500, max: 700 },
  { value: "700-1000", label: "700 – 1,000 ft²", min: 700, max: 1000 },
  { value: "1000-plus", label: "1,000 ft²+", min: 1000, max: Infinity },
];

export const floorOptions: { value: string; label: string }[] = [
  { value: "all", label: "Any floor" },
  { value: "low", label: "Low (1–10/F)" },
  { value: "mid", label: "Mid (11–25/F)" },
  { value: "high", label: "High (26/F+)" },
];

export const housingOptions: { value: string; label: string }[] = [
  { value: "all", label: "All housing" },
  { value: "private", label: "Private only" },
  { value: "public", label: "Public / subsidised" },
];

export const yearOptions: { value: string; label: string }[] = [
  { value: "all", label: "All dates" },
  { value: "2023", label: "2023" },
  { value: "2022", label: "2022" },
  { value: "2021", label: "2021" },
  { value: "2020", label: "2020" },
];

export const sortOptions: { value: SortKey; label: string }[] = [
  { value: "newest", label: "Newest transaction" },
  { value: "oldest", label: "Oldest transaction" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "area-desc", label: "Largest area" },
  { value: "rate-asc", label: "Lowest HK$/ft²" },
];

export function sortOptionsFor(_mode: Mode) {
  return sortOptions;
}

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

export function filterListings(all: Listing[], f: Filters): Listing[] {
  const q = normalize(f.query);
  const price = priceOptions.find((p) => p.value === f.price) ?? priceOptions[0];
  const area = areaOptions.find((a) => a.value === f.area) ?? areaOptions[0];

  const out = all.filter((l) => {
    if (q && !normalize(`${l.address} ${l.district}`).includes(q)) return false;
    if (f.district !== "all" && l.district !== f.district) return false;
    if (l.price < price.min || l.price >= price.max) return false;
    if (l.area < area.min || l.area >= area.max) return false;
    if (f.floor !== "all" && floorBand(l.floor) !== f.floor) return false;
    if (f.publicHousing === "public" && !l.publicHousing) return false;
    if (f.publicHousing === "private" && l.publicHousing) return false;
    if (f.year !== "all" && !l.dateISO.startsWith(f.year)) return false;
    return true;
  });

  const sorters: Record<SortKey, (a: Listing, b: Listing) => number> = {
    newest: (a, b) => b.dateISO.localeCompare(a.dateISO) || a.id.localeCompare(b.id),
    oldest: (a, b) => a.dateISO.localeCompare(b.dateISO) || a.id.localeCompare(b.id),
    "price-asc": (a, b) => a.price - b.price,
    "price-desc": (a, b) => b.price - a.price,
    "area-desc": (a, b) => b.area - a.area,
    "rate-asc": (a, b) => a.unitRate - b.unitRate,
  };
  return out.sort(sorters[f.sort]);
}

/* ---------- result summary ---------- */

export interface ResultSummary {
  count: number;
  medianPrice: number;
  medianUnitRate: number;
  dateMin: string;
  dateMax: string;
  mappable: number;
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Computed over the complete filtered result set, not just the visible page. */
export function summarize(rows: Listing[]): ResultSummary {
  return {
    count: rows.length,
    medianPrice: Math.round(median(rows.map((r) => r.price))),
    medianUnitRate: Math.floor(median(rows.map((r) => r.unitRate))),
    dateMin: rows.reduce((m, r) => (!m || r.dateISO < m ? r.dateISO : m), ""),
    dateMax: rows.reduce((m, r) => (r.dateISO > m ? r.dateISO : m), ""),
    mappable: rows.filter((r) => r.mapped).length,
  };
}

/** Deterministic gradient thumbnail class picker so cards feel varied but stable. */
export function thumbIndex(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) % 997;
  return h % 6;
}

/* ---------- estate roll-ups ---------- */

export interface EstateRollup {
  key: string;
  name: string;
  district: string;
  districtIndex: number;
  /** Recorded sale transactions inside the current match set. */
  count: number;
  addressCount: number;
  latestDate: string;
  latestPrice: number;
  medianPrice: number;
  medianUnitRate: number;
  medianArea: number;
  lat: number;
  lng: number;
  mapped: boolean;
  stationIdx: number;
  stationM: number;
}

export const estateKeyOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Group a filtered transaction set into estate/development roll-ups. */
export function rollupEstates(rows: Listing[]): EstateRollup[] {
  const groups = new Map<string, Listing[]>();
  for (const r of rows) {
    const k = estateKeyOf(r.estate);
    const g = groups.get(k);
    if (g) g.push(r);
    else groups.set(k, [r]);
  }

  const out: EstateRollup[] = [];
  for (const [key, list] of groups) {
    const latest = list.reduce((b, r) => (r.dateISO > b.dateISO ? r : b), list[0]);
    const plotted = list.find((r) => r.mapped);
    out.push({
      key,
      name: list[0].estate,
      district: list[0].district,
      districtIndex: -1,
      count: list.length,
      addressCount: new Set(list.map((r) => r.address)).size,
      latestDate: latest.dateISO,
      latestPrice: latest.price,
      medianPrice: Math.round(median(list.map((r) => r.price))),
      medianUnitRate: Math.floor(median(list.map((r) => r.unitRate))),
      medianArea: Math.round(median(list.map((r) => r.area))),
      lat: plotted?.lat ?? 0,
      lng: plotted?.lng ?? 0,
      mapped: Boolean(plotted),
      stationIdx: plotted?.stationIdx ?? -1,
      stationM: plotted?.stationM ?? -1,
    });
  }
  return out;
}

export type EstateSortKey = SortKey;

export function sortEstates(list: EstateRollup[], key: SortKey): EstateRollup[] {
  const cmp: Record<SortKey, (a: EstateRollup, b: EstateRollup) => number> = {
    newest: (a, b) => b.latestDate.localeCompare(a.latestDate) || b.count - a.count,
    oldest: (a, b) => a.latestDate.localeCompare(b.latestDate) || b.count - a.count,
    "price-asc": (a, b) => a.medianPrice - b.medianPrice,
    "price-desc": (a, b) => b.medianPrice - a.medianPrice,
    "area-desc": (a, b) => b.medianArea - a.medianArea,
    "rate-asc": (a, b) => a.medianUnitRate - b.medianUnitRate,
  };
  return [...list].sort((a, b) => cmp[key](a, b) || a.name.localeCompare(b.name));
}

/** A roll-up rendered as a map marker (estate-level pin). */
export function rollupToMarker(e: EstateRollup): Listing {
  return {
    id: `E:${e.name}`,
    date: "",
    dateISO: e.latestDate,
    address: e.name,
    estate: e.name,
    price: e.medianPrice,
    area: e.medianArea,
    unitRate: e.medianUnitRate,
    district: e.district,
    tower: "",
    flat: "",
    phase: "",
    block: "",
    floor: "",
    publicHousing: false,
    lat: e.lat,
    lng: e.lng,
    mapped: e.mapped,
    stationIdx: e.stationIdx,
    stationM: e.stationM,
    summaryCount: e.count,
  };
}

/** Full-dataset context line used in the footer badge. */
export function datasetLine(m: Manifest): string {
  const homes = (m as unknown as { homes?: number }).homes ?? m.transactions;
  const src =
    (m as unknown as { sourceTransactionRows?: number }).sourceTransactionRows ?? m.sourceRows;
  return `${formatCount(m.estateCount)} estates • ${formatCount(src)} recorded sales across ${formatCount(homes)} unique addresses • ${m.districtCount} districts • ${m.dateMin.slice(0, 4)}–${m.dateMax.slice(0, 4)}`;
}


