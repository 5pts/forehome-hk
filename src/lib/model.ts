import { rawModel } from "./property";

export interface EstateAnchor {
  estate: string;
  lat: number;
  lng: number;
  start: number;
  count: number;
}

export interface ModelMetrics {
  trainingRows: number;
  calibrationRows: number;
  calibrationCoverage: number;
  medianAbsolutePercentageError: number;
  dateMin: string;
  dateMax: string;
}

export interface ModelInfo {
  name: string;
  sourceNotebook: string;
  algorithm: string;
  features: string[];
  metrics: ModelMetrics;
  trainingEstateCount: number;
  trainingUsableRows: number;
  areaGrid: number[];
  floorGrid: number[];
  estates: EstateAnchor[];
  grid: number[][];
  implementationNote: string;
  disclaimer: string;
}

export const model = rawModel as unknown as ModelInfo;
export const estates = model.estates;
export const areaGrid = model.areaGrid;
export const floorGrid = model.floorGrid;

export interface Estimate {
  priceLow: number;
  pricePoint: number;
  priceHigh: number;
  expectedAnnualChangePct: number;
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

/** Bracket a value inside a sorted grid, returning indices and blend weight. */
function bracket(grid: number[], value: number): { i0: number; i1: number; t: number } {
  if (value <= grid[0]) return { i0: 0, i1: 0, t: 0 };
  const last = grid.length - 1;
  if (value >= grid[last]) return { i0: last, i1: last, t: 0 };
  let i = 0;
  while (i < last && grid[i + 1] < value) i += 1;
  const span = grid[i + 1] - grid[i];
  return { i0: i, i1: i + 1, t: span === 0 ? 0 : (value - grid[i]) / span };
}

function rowAt(anchor: EstateAnchor, ai: number, fi: number, publicFlag: 0 | 1): number[] {
  const idx = anchor.start + ai * (floorGrid.length * 2) + fi * 2 + publicFlag;
  return model.grid[idx];
}

function mix(a: number[], b: number[], t: number): number[] {
  return a.map((v, i) => v + (b[i] - v) * t);
}

/** Nearest estate anchor by great-circle-ish planar distance. */
export function nearestEstate(lat: number, lng: number): EstateAnchor {
  let best = estates[0];
  let bestD = Infinity;
  for (const e of estates) {
    const dx = (e.lng - lng) * Math.cos((22.35 * Math.PI) / 180);
    const dy = e.lat - lat;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

export function findEstate(name: string): EstateAnchor | undefined {
  return estates.find((e) => e.estate === name);
}

/**
 * Bilinear interpolation of the exported prediction grid between the nearest
 * area and floor anchors for the chosen public-housing flag.
 */
export function estimate(
  anchor: EstateAnchor,
  area: number,
  floor: number,
  publicHousing: boolean,
): Estimate {
  const a = bracket(areaGrid, clamp(area, areaGrid[0], areaGrid[areaGrid.length - 1]));
  const f = bracket(floorGrid, clamp(floor, floorGrid[0], floorGrid[floorGrid.length - 1]));
  const p: 0 | 1 = publicHousing ? 1 : 0;

  const r00 = rowAt(anchor, a.i0, f.i0, p);
  const r01 = rowAt(anchor, a.i0, f.i1, p);
  const r10 = rowAt(anchor, a.i1, f.i0, p);
  const r11 = rowAt(anchor, a.i1, f.i1, p);

  const lowRow = mix(r00, r01, f.t);
  const highRow = mix(r10, r11, f.t);
  const out = mix(lowRow, highRow, a.t);

  return {
    priceLow: out[3],
    pricePoint: out[4],
    priceHigh: out[5],
    expectedAnnualChangePct: out[6],
  };
}

