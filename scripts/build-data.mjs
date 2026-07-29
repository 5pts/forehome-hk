/**
 * ForeHome transaction data preprocessor.
 *
 * Deterministic: same CSV in => byte-identical assets out. No timestamps, no
 * randomness, no network. Run with `bun scripts/build-data.mjs`.
 *
 * Input : data/housing_clean_nonrental.csv (47,891 clean non-rental sale rows)
 * Output: public/data/manifest.json          summary + district table
 *         public/data/estates.json           estate-level map/search summary
 *         public/data/addresses.json         full-address search index
 *         public/data/tx/<district>.json     transaction chunks
 */

import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CSV = path.join(ROOT, "data/housing_clean_nonrental.csv");
const OUT = path.join(ROOT, "public/data");

/* ---------- geo helpers ---------- */

const BBOX = { latMin: 22.15, latMax: 22.6, lngMin: 113.8, lngMax: 114.55 };
const inHK = (lat, lng) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  lat >= BBOX.latMin &&
  lat <= BBOX.latMax &&
  lng >= BBOX.lngMin &&
  lng <= BBOX.lngMax;

const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
function haversine(aLat, aLng, bLat, bLng) {
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

const stations = JSON.parse(readFileSync(path.join(ROOT, "src/data/mtr_stations.json"), "utf8"))
  .stations;

function nearestStation(lat, lng) {
  let bi = -1;
  let bd = Infinity;
  for (let i = 0; i < stations.length; i += 1) {
    const d = haversine(lat, lng, stations[i].latitude, stations[i].longitude);
    if (d < bd) {
      bd = d;
      bi = i;
    }
  }
  return [bi, Math.round(bd)];
}

/* ---------- small utils ---------- */

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function median(sorted) {
  const n = sorted.length;
  if (!n) return 0;
  const m = n >> 1;
  return n % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
}
const med = (arr) => median([...arr].sort((a, b) => a - b));

function parseCsv(text) {
  const rows = [];
  let field = "";
  let row = [];
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") field += c;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/* ---------- manual verified overrides ---------- */

const ESTATE_OVERRIDES = {
  monterey: {
    estate: "Monterey",
    lat: 22.30265,
    lng: 114.2618,
    district: "Sai Kung / Tseung Kwan O",
    note: "Verified address: 23 Tong Chun Street, Tseung Kwan O. CSV geocodes for this estate were inconsistent (California, Mong Kok, Tai Wo Hau).",
  },
};

/* ---------- parse ---------- */

const raw = parseCsv(readFileSync(CSV, "utf8"));
const header = raw[0].map((h) => h.trim());
const idx = (name) => header.indexOf(name);
const cDate = idx("date");
const cAddr = idx("address");
const cPrice = idx("price");
const cArea = idx("saleable_area(ft^2)");
const cDist = idx("district");
const cPub = idx("Public Housing");
const cFloor = idx("floor");
const cLat = idx("lat");
const cLng = idx("lng");

const sourceRows = raw.length - 1;
const seen = new Set();
let duplicateRows = 0;
const records = [];

for (let i = 1; i < raw.length; i += 1) {
  const r = raw[i];
  if (!r || r.length < header.length) continue;
  const key = r.join("\u0001");
  if (seen.has(key)) {
    duplicateRows += 1;
    continue;
  }
  seen.add(key);

  const address = r[cAddr].trim();
  const estate = address.split(",")[0].trim();
  records.push({
    dateISO: r[cDate].trim(),
    address,
    estate,
    estateKey: estate,
    price: Math.round(Number(r[cPrice])),
    area: Math.round(Number(r[cArea])),
    district: r[cDist].trim(),
    publicHousing: r[cPub].trim().toLowerCase() === "true" ? 1 : 0,
    floor: Math.round(Number(r[cFloor])),
    lat: Number(r[cLat]),
    lng: Number(r[cLng]),
  });
}

/* ---------- estate coordinate validation ---------- */

const byEstate = new Map();
for (const rec of records) {
  let e = byEstate.get(rec.estateKey);
  if (!e) {
    e = { key: rec.estateKey, name: rec.estate, rows: [] };
    byEstate.set(rec.estateKey, e);
  }
  e.rows.push(rec);
}

const CLUSTER_M = 1500;
const CLUSTER_SHARE = 0.5;
let outOfBoxRows = 0;
let inconsistentEstates = 0;

for (const e of byEstate.values()) {
  const override = ESTATE_OVERRIDES[norm(e.key)];
  if (override) {
    e.rep = { lat: override.lat, lng: override.lng };
    e.overridden = true;
    for (const rec of e.rows) {
      rec.lat = override.lat;
      rec.lng = override.lng;
      rec.trusted = 1;
      rec.district = override.district;
    }
    continue;
  }

  const valid = e.rows.filter((rec) => inHK(rec.lat, rec.lng));
  outOfBoxRows += e.rows.length - valid.length;

  if (!valid.length) {
    e.rep = null;
  } else {
    // Greedy 1.5 km clustering of the estate's in-bbox geocodes. A name can
    // legitimately sit in two places (same estate name, different district),
    // so each cluster of >= 3 rows earns its own validated point; rows in
    // thin, scattered clusters stay unplotted and are flagged for review.
    const clusters = [];
    for (const v of valid) {
      const hit = clusters.find((c) => haversine(v.lat, v.lng, c.lat, c.lng) <= CLUSTER_M);
      if (hit) {
        hit.rows.push(v);
        hit.lat = med(hit.rows.map((r) => r.lat));
        hit.lng = med(hit.rows.map((r) => r.lng));
      } else {
        clusters.push({ lat: v.lat, lng: v.lng, rows: [v] });
      }
    }
    clusters.sort((a, b) => b.rows.length - a.rows.length);
    const main = clusters[0];
    e.rep =
      main && (main.rows.length >= 3 || main.rows.length / valid.length >= CLUSTER_SHARE)
        ? { lat: main.lat, lng: main.lng }
        : null;
    e.clusters = clusters;
  }
  if (!e.rep) inconsistentEstates += 1;

  // Rows are plotted at the estate's validated representative point, never at
  // an unaudited per-row geocode.
  const trustedClusters = (e.clusters ?? []).filter(
    (c) => c.rows.length >= 3 || (e.rep && haversine(c.lat, c.lng, e.rep.lat, e.rep.lng) <= CLUSTER_M),
  );
  const point = new Map();
  for (const c of trustedClusters) for (const r of c.rows) point.set(r, c);
  for (const rec of e.rows) {
    const c = point.get(rec);
    rec.trusted = c ? 1 : 0;
    if (c) {
      rec.lat = c.lat;
      rec.lng = c.lng;
    }
  }
}

/* ---------- ordering: newest first, deterministic ---------- */

records.sort(
  (a, b) =>
    b.dateISO.localeCompare(a.dateISO) ||
    a.address.localeCompare(b.address) ||
    a.price - b.price ||
    a.area - b.area ||
    a.floor - b.floor,
);

// Every cleaned historical sale is kept: repeat sales of the same address are
// separate recorded transactions and surface in an estate's sale history.
const totalTransactionRows = records.length;
const uniqueAddressCount = new Set(records.map((r) => r.address)).size;
const repeatSalesCollapsed = 0;

records.forEach((rec, i) => {
  rec.id = `H${String(i + 1).padStart(6, "0")}`;
});


/* ---------- districts ---------- */

const districtNames = [...new Set(records.map((r) => r.district))].sort();
const districtIndex = new Map(districtNames.map((n, i) => [n, i]));

const districts = districtNames.map((name) => {
  const rows = records.filter((r) => r.district === name);
  const trusted = rows.filter((r) => r.trusted);
  return {
    name,
    slug: slug(name),
    count: rows.length,
    medianPrice: Math.round(med(rows.map((r) => r.price))),
    medianArea: Math.round(med(rows.map((r) => r.area))),
    medianUnitRate: Math.floor(med(rows.map((r) => r.price / r.area))),
    lat: trusted.length ? Number(med(trusted.map((r) => r.lat)).toFixed(5)) : 22.3193,
    lng: trusted.length ? Number(med(trusted.map((r) => r.lng)).toFixed(5)) : 114.1694,
  };
});

/* ---------- chunks ---------- */

if (existsSync(OUT)) rmSync(OUT, { recursive: true });
mkdirSync(path.join(OUT, "tx"), { recursive: true });

const chunkFiles = [];
for (const d of districts) {
  const rows = records
    .filter((r) => r.district === d.name)
    .map((r) => {
      const st = r.trusted ? nearestStation(r.lat, r.lng) : [-1, -1];
      return [
        r.id,
        r.dateISO,
        r.address,
        r.price,
        r.area,
        r.floor,
        r.publicHousing,
        r.trusted ? Number(r.lat.toFixed(5)) : 0,
        r.trusted ? Number(r.lng.toFixed(5)) : 0,
        r.trusted ? 1 : 0,
        st[0],
        st[1],
      ];
    });
  const file = `tx/${d.slug}.json`;
  const json = JSON.stringify({ district: d.name, count: rows.length, rows });
  writeFileSync(path.join(OUT, file), json);
  chunkFiles.push({ slug: d.slug, bytes: Buffer.byteLength(json) });
}

/* ---------- default "recent" chunk ---------- */

const RECENT = 600;
const recentRows = records.slice(0, RECENT).map((r) => {
  const st = r.trusted ? nearestStation(r.lat, r.lng) : [-1, -1];
  return [
    r.id,
    r.dateISO,
    r.address,
    r.price,
    r.area,
    r.floor,
    r.publicHousing,
    r.trusted ? Number(r.lat.toFixed(5)) : 0,
    r.trusted ? Number(r.lng.toFixed(5)) : 0,
    r.trusted ? 1 : 0,
    st[0],
    st[1],
  ];
});
writeFileSync(
  path.join(OUT, "tx/_recent.json"),
  JSON.stringify({ district: "_recent", count: recentRows.length, rows: recentRows }),
);

/* ---------- rebuild estate row lists from the final records ---------- */

for (const e of byEstate.values()) e.rows = [];
for (const rec of records) {
  const e = byEstate.get(rec.estateKey);
  if (e) e.rows.push(rec);
}
for (const [key, e] of [...byEstate.entries()]) {
  if (!e.rows.length) byEstate.delete(key);
}

/* ---------- estate summary ---------- */

const estates = [...byEstate.values()]
  .map((e) => {
    const prices = e.rows.map((r) => r.price);
    const rep = e.rep;
    const latest = e.rows.reduce(
      (best, r) => (!best || r.dateISO > best.dateISO ? r : best),
      null,
    );
    const st = rep ? nearestStation(rep.lat, rep.lng) : [-1, -1];
    return [
      e.name,
      districtIndex.get(e.rows[0].district) ?? 0,
      e.rows.length,
      Math.round(med(prices)),
      Math.round(med(e.rows.map((r) => r.area))),
      Math.floor(med(e.rows.map((r) => r.price / r.area))),
      rep ? Number(rep.lat.toFixed(5)) : 0,
      rep ? Number(rep.lng.toFixed(5)) : 0,
      latest ? latest.dateISO : "",
      rep ? 0 : 1,
      latest ? latest.price : 0,
      st[0],
      st[1],
      new Set(e.rows.map((r) => r.address)).size,
    ];
  })
  .sort((a, b) => String(a[0]).localeCompare(String(b[0])));

writeFileSync(
  path.join(OUT, "estates.json"),
  JSON.stringify({
    fields: [
      "name",
      "districtIndex",
      "count",
      "medianPrice",
      "medianArea",
      "medianUnitRate",
      "lat",
      "lng",
      "latestDate",
      "needsReview",
      "latestPrice",
      "stationIdx",
      "stationM",
      "addressCount",
    ],

    estates,
  }),
);

/* ---------- address index ---------- */

const addrMap = new Map();
for (const r of records) {
  const e = addrMap.get(r.address);
  if (e) e[2] += 1;
  else addrMap.set(r.address, [r.address, districtIndex.get(r.district) ?? 0, 1]);
}
const addresses = [...addrMap.values()].sort((a, b) => a[0].localeCompare(b[0]));
writeFileSync(
  path.join(OUT, "addresses.json"),
  JSON.stringify({ fields: ["address", "districtIndex", "count"], addresses }),
);

/* ---------- manifest ---------- */

const unmapped = records.filter((r) => !r.trusted).length;
const manifest = {
  source: "housing_clean_nonrental.csv",
  sourceRows,
  duplicateRowsRemoved: duplicateRows,
  sourceTransactionRows: totalTransactionRows,
  repeatSalesCollapsed,
  homes: uniqueAddressCount,
  transactions: records.length,

  estateCount: byEstate.size,
  uniqueAddresses: addresses.length,
  districtCount: districts.length,
  privateRows: records.filter((r) => !r.publicHousing).length,
  publicRows: records.filter((r) => r.publicHousing).length,
  dateMin: records.reduce((m, r) => (r.dateISO < m ? r.dateISO : m), "9999"),
  dateMax: records.reduce((m, r) => (r.dateISO > m ? r.dateISO : m), ""),
  medianPrice: Math.round(med(records.map((r) => r.price))),
  medianUnitRate: Math.floor(med(records.map((r) => r.price / r.area))),
  geo: {
    bbox: BBOX,
    outOfBoundsRows: outOfBoxRows,
    unmappableRows: unmapped,
    estatesWithoutRepresentative: inconsistentEstates,
    overrides: Object.values(ESTATE_OVERRIDES).map((o) => ({
      estate: o.estate,
      lat: o.lat,
      lng: o.lng,
      district: o.district,
      note: o.note,
    })),
    note: "Every cleaned historical sale is kept as its own recorded transaction, including repeat sales of the same address. Price, saleable area, floor and public-housing flag come from the cleaned source. Coordinates are validated per estate; addresses far from an estate's cluster are flagged 'Map location needs review' and not plotted.",
  },
  stationNote:
    "Nearest MTR station and distance are recomputed from the bundled 97-station official dataset with the Haversine formula. Straight-line distance, not walking time.",
  datasetNote:
    "Recorded Hong Kong non-rental sale transactions between 2020-03-10 and 2023-03-10, grouped by estate/development.",

  districts,
};
writeFileSync(path.join(OUT, "manifest.json"), JSON.stringify(manifest));

/* ---------- report ---------- */

const totalChunkBytes = chunkFiles.reduce((s, c) => s + c.bytes, 0);
console.log(
  JSON.stringify(
    {
      sourceRows,
      duplicateRowsRemoved: duplicateRows,
      sourceTransactionRows: totalTransactionRows,
      repeatSalesCollapsed,
      transactions: records.length,
      uniqueAddressCount,
      estates: byEstate.size,
      uniqueAddresses: addresses.length,
      districts: districts.length,
      outOfBoundsRows: outOfBoxRows,
      unmappableRows: unmapped,
      estatesWithoutRepresentative: inconsistentEstates,
      chunkBytes: totalChunkBytes,
    },
    null,
    2,
  ),
);

