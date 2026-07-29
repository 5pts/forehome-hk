import type { Listing } from "./property";

/**
 * Indicative rent model (demo).
 *
 * Datasetv2 contains SALE transactions only. To offer a rent view without
 * pretending to observe rental listings, we derive a monthly figure from each
 * listing's ForeHome model value (falling back to the recorded sale price)
 * using a conservative, documented gross annual rental yield that varies by
 * region. The calculation is deterministic: same listing, same number.
 */

export const YIELD_TABLE: { region: string; grossAnnualYield: number }[] = [
  { region: "Hong Kong Island", grossAnnualYield: 0.026 },
  { region: "Kowloon", grossAnnualYield: 0.029 },
  { region: "New Territories", grossAnnualYield: 0.032 },
];

export const PUBLIC_HOUSING_YIELD_UPLIFT = 0.004;

function regionKey(district: string): string {
  if (district.startsWith("Kowloon")) return "Kowloon";
  if (
    district.startsWith("New Territories") ||
    /Tuen Mun|Yuen Long|Tsuen Wan|Kwai Tsing|Sha Tin|Tai Po|Sai Kung|North/.test(district)
  )
    return "New Territories";
  return "Hong Kong Island";
}

export function grossYieldFor(listing: Listing): number {
  const row = YIELD_TABLE.find((y) => y.region === regionKey(listing.district)) ?? YIELD_TABLE[0];
  return row.grossAnnualYield + (listing.publicHousing ? PUBLIC_HOUSING_YIELD_UPLIFT : 0);
}

/** Sale-value anchor used for the rent derivation. */
export function rentAnchor(listing: Listing): number {
  return listing.valuation?.pricePoint || listing.price;
}

/** Deterministic indicative monthly rent in HK$, rounded to the nearest 100. */
export function monthlyRent(listing: Listing): number {
  const monthly = (rentAnchor(listing) * grossYieldFor(listing)) / 12;
  return Math.round(monthly / 100) * 100;
}

export function monthlyRentPerFt(listing: Listing): number {
  if (!listing.area) return 0;
  return monthlyRent(listing) / listing.area;
}

export function formatRent(rent: number): string {
  return `HK$${Math.round(rent).toLocaleString("en-US")}/mo`;
}

export function formatRentRate(rate: number): string {
  return `HK$${rate.toFixed(1)}/ft²/mo`;
}

export const RENT_NOTICE =
  "Indicative rent derived from historical sale values; not an observed rental listing.";

