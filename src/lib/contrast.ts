/**
 * Colour arithmetic for the contrast tests (ADR-005) and the D11 label shade.
 * Colours are sRGB triples in 0..1. mix() is CSS color-mix(in srgb, a p%, b):
 * a straight blend of the encoded sRGB values, which is also how a browser
 * composites text drawn at opacity p over an opaque background.
 */
export type Rgb = readonly [number, number, number];

export function parseHex(hex: string): Rgb {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) throw new Error(`not a #RRGGBB colour: "${hex}"`);
  const v = m[1] as string;
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255) as unknown as Rgb;
}

export function toHex(rgb: Rgb): string {
  return '#' + rgb.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0').toUpperCase()).join('');
}

/** color-mix(in srgb, a weight, b): weight is the share of a, from 0 to 1. */
export function mix(a: Rgb, weight: number, b: Rgb): Rgb {
  if (!(weight >= 0 && weight <= 1)) throw new Error(`mix weight ${weight} is outside 0..1`);
  return [0, 1, 2].map((i) => (a[i] as number) * weight + (b[i] as number) * (1 - weight)) as unknown as Rgb;
}

/** WCAG 2.2 relative luminance. */
export function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as unknown as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.2 contrast ratio, from 1 to 21. */
export function contrast(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * D11: the lightest shade of a colour (mixed with black in 1% steps) on which
 * the text colour reaches the minimum ratio. A colour that already passes is
 * returned unchanged.
 */
export function labelShade(background: string, text = '#FFFFFF', min = 4.5): string {
  const bg = parseHex(background);
  const fg = parseHex(text);
  for (let percent = 100; percent >= 0; percent -= 1) {
    const shade = mix(bg, percent / 100, [0, 0, 0]);
    // Compare the shade as it will be written (rounded to #RRGGBB), not the exact blend.
    if (contrast(fg, parseHex(toHex(shade))) >= min) return toHex(shade);
  }
  throw new Error(`no shade of ${background} reaches ${min}:1 with ${text}`);
}
