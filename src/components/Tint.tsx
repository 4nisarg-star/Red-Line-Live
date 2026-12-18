interface Props {
  brightness: number;
  warmth: number;
}

/** How much of the blue and green is taken out at the warmest setting. */
const BLUE_CUT = 0.62;
const GREEN_CUT = 0.24;

/** The colour the screen is multiplied by for a brightness and warmth setting, as r, g, b in 0 to 255. */
export function tintColor(brightness: number, warmth: number): [number, number, number] {
  const b = Math.max(0.2, Math.min(1, brightness));
  const w = Math.max(0, Math.min(1, warmth));
  return [255 * b, 255 * b * (1 - GREEN_CUT * w), 255 * b * (1 - BLUE_CUT * w)].map(Math.round) as [number, number, number];
}

/** Dims and warms the whole screen. Renders nothing at full brightness and neutral colour. */
export function Tint({ brightness, warmth }: Props) {
  const [r, g, b] = tintColor(brightness, warmth);
  if (r === 255 && g === 255 && b === 255) return null;
  return <div className="tint" style={{ background: `rgb(${r}, ${g}, ${b})` }} aria-hidden="true" />;
}
