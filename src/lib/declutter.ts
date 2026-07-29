/**
 * Tiny greedy screen-space decluttering used by both map renderers so that
 * price capsules never form a wall of overlapping labels.
 */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Candidate<T> {
  key: string;
  /** Lower number wins the space. */
  priority: number;
  box: Box;
  payload: T;
}

function overlaps(a: Box, b: Box, pad: number) {
  return (
    a.x - pad < b.x + b.w + pad &&
    a.x + a.w + pad > b.x - pad &&
    a.y - pad < b.y + b.h + pad &&
    a.y + a.h + pad > b.y - pad
  );
}

/**
 * Returns the set of keys that may render their full label. Everything else
 * should degrade to a small dot.
 */
export function declutter<T>(candidates: Candidate<T>[], pad = 3): Set<string> {
  const kept: Box[] = [];
  const keys = new Set<string>();
  const sorted = [...candidates].sort((a, b) => a.priority - b.priority);
  for (const c of sorted) {
    if (kept.some((b) => overlaps(c.box, b, pad))) continue;
    kept.push(c.box);
    keys.add(c.key);
  }
  return keys;
}

/** Rough capsule width for a price label, in CSS pixels. */
export function capsuleWidth(label: string, withGlyph: boolean, extra = 0) {
  return label.length * 7.2 + (withGlyph ? 18 : 8) + 12 + extra;
}

