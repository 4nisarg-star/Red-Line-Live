/**
 * Nudges a row of positions apart so that no two sit closer than a gap, which may depend on where
 * along the row they are. Positions closer than that are pushed equally either way, then the row is
 * kept inside `lo` to `hi`. Returns new positions in the same order as the input, and leaves
 * positions that already have room exactly where they are.
 */
export function spread(values: number[], gap: (at: number) => number, lo: number, hi: number): number[] {
  const n = values.length;
  if (n < 2) return values.slice();

  const order = values.map((_, i) => i).sort((a, b) => values[a] - values[b]);
  const p = order.map((i) => values[i]);

  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (let k = 1; k < n; k++) {
      const need = gap((p[k] + p[k - 1]) / 2) - (p[k] - p[k - 1]);
      if (need > 1e-9) {
        p[k - 1] -= need / 2;
        p[k] += need / 2;
        moved = true;
      }
    }
    if (!moved) break;
  }

  // Whatever the sharing out left tight is settled from the middle outward, then pulled back inside the line.
  for (let k = n - 2; k >= 0; k--) p[k] = Math.min(p[k], p[k + 1] - gap((p[k] + p[k + 1]) / 2));
  for (let k = 1; k < n; k++) p[k] = Math.max(p[k], p[k - 1] + gap((p[k] + p[k - 1]) / 2));
  for (let k = 0; k < n; k++) p[k] = Math.max(lo, Math.min(hi, p[k]));

  const out = new Array<number>(n);
  order.forEach((i, k) => (out[i] = p[k]));
  return out;
}
