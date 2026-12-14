/**
 * Line widths (in percent) for skeleton rows. They vary a little, so the
 * placeholder looks like real names rather than a striped block, and they are
 * the same on every render, so nothing jumps while loading.
 */
export function skeletonWidths(count: number, seed = 1, min = 45, max = 85) {
  const widths: number[] = [];
  let value = Math.max(1, Math.floor(seed)) % 2147483647;
  for (let index = 0; index < Math.max(0, Math.floor(count)); index += 1) {
    value = (value * 48271) % 2147483647;
    widths.push(min + (value % (max - min + 1)));
  }
  return widths;
}
