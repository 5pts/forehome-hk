import estatePhotoCatalog from "@/data/estate_photos.json";
import type { Listing, ListingImage } from "./property";
import { haversine } from "./mtr";

export interface ResolvedPhoto {
  kind: "estate" | "nearby" | "map" | "review";
  image?: ListingImage;
  /** Estate the photo actually depicts (for nearby photos). */
  sourceEstate?: string;
  /** Straight-line metres from the listing to the photographed estate. */
  metres?: number;
  badge: string;
  alt: string;
}

/** "Lai Yan Court, Lai Lam House (Block C), Upper Floor, Flat 6" -> "Lai Yan Court" */
export function estateNameOf(address: string): string {
  return address.split(",")[0].trim();
}

export function formatPhotoDistance(metres: number): string {
  if (metres < 950) return `${Math.round(metres / 10) * 10} m`;
  return `${(metres / 1000).toFixed(1)} km`;
}

interface PoolEntry {
  image: ListingImage;
  estate: string;
  lat: number;
  lng: number;
}

const catalog = estatePhotoCatalog as unknown as {
  estates: Record<string, { estate: string; lat: number; lng: number; image: ListingImage }>;
};

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/**
 * 304 audited exact Wikimedia Commons estate photos, preserved from the
 * manually reviewed ForeHome v4 photo pass and re-keyed by estate name.
 */
const pool: PoolEntry[] = Object.values(catalog.estates);
const byEstate = new Map(Object.entries(catalog.estates));

export const verifiedPhotoCount = pool.length;

function resolveFor(estate: string, lat: number, lng: number, mapped: boolean): ResolvedPhoto {
  const exact = byEstate.get(normalize(estate));
  if (exact) {
    return {
      kind: "estate",
      image: exact.image,
      badge: "Estate photo",
      alt: `Photo of ${exact.estate}`,
    };
  }

  if (!mapped) {
    return {
      kind: "review",
      badge: "Map location needs review",
      alt: `No verified photo or coordinate for ${estate}`,
    };
  }

  let best: PoolEntry | null = null;
  let bestD = Infinity;
  for (const p of pool) {
    const d = haversine(lat, lng, p.lat, p.lng);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }

  if (!best) {
    return { kind: "map", badge: "Location map", alt: `Location map for ${estate}` };
  }

  return {
    kind: "nearby",
    image: best.image,
    sourceEstate: best.estate,
    metres: bestD,
    badge: `Nearby estate photo · ${best.estate} · ${formatPhotoDistance(bestD)} away`,
    alt: `Nearby estate photo: ${best.estate}`,
  };
}

/** Memoized per estate — never O(n²) per render. */
const cache = new Map<string, ResolvedPhoto>();

export function photoFor(listing: Listing): ResolvedPhoto {
  const key = `${listing.estate || estateNameOf(listing.address)}|${listing.mapped ? 1 : 0}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = resolveFor(
      listing.estate || estateNameOf(listing.address),
      listing.lat,
      listing.lng,
      listing.mapped,
    );
    cache.set(key, hit);
  }
  return hit;
}

