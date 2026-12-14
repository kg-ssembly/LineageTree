/** Pure shadow helpers (no react-native import, so node tests can load them). */
export type ShadowSpec = { color?: string; opacity: number; radius: number; x?: number; y?: number; elevation?: number };

/** Colour with alpha, from #rgb, #rrggbb, #rrggbbaa, rgb() or rgba(). Unknown formats fall back to black. */
export function withAlpha(color: string, opacity: number) {
  const alpha = Math.min(1, Math.max(0, opacity));
  const value = color.trim();
  let r = 0; let g = 0; let b = 0; let a = 1;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value);
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(value);
  if (hex) {
    const digits = hex[1].length === 3 ? hex[1].split('').map((digit) => digit + digit).join('') : hex[1];
    r = parseInt(digits.slice(0, 2), 16); g = parseInt(digits.slice(2, 4), 16); b = parseInt(digits.slice(4, 6), 16);
    if (digits.length === 8) a = parseInt(digits.slice(6, 8), 16) / 255;
  } else if (rgb) {
    [r, g, b] = [rgb[1], rgb[2], rgb[3]].map(Number);
    if (rgb[4] !== undefined) a = Number(rgb[4]);
  } else if (value === 'transparent') {
    a = 0;
  }
  const finalAlpha = Math.round(alpha * a * 1000) / 1000;
  return `rgba(${r}, ${g}, ${b}, ${finalAlpha})`;
}

export function toBoxShadow({ color = '#000000', opacity, radius, x = 0, y = 0 }: ShadowSpec) {
  if (opacity <= 0) return 'none';
  return `${x}px ${y}px ${radius}px ${withAlpha(color, opacity)}`;
}
