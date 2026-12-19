import type { MotionValue } from 'motion/react';
import { m, useAnimationFrame, useMotionValue } from 'motion/react';
import { useId, useRef } from 'react';
import { clampIndex } from '../lib/line';
import { placeOn } from '../lib/place';
import type { Shape } from '../lib/shape';
import { trailPath } from '../lib/trail';
import type { Direction } from '../lib/types';

interface Props {
  shape: Shape;
  /** Where the list is centred, as a fractional station index. The ball sits on the track at that place. */
  pos: MotionValue<number>;
  /** The zoom is open, so the ball is showing */
  open: boolean;
  /** The committed station, whose ring the ball comes out of and goes back into */
  sel: number;
  /** The ball has just gone into the ring */
  onArrive: () => void;
}

/** The trail's box: the longest it can be, and room for it to bend with the track. */
const REACH = 150;
const BEND = 44;
/**
 * How far behind the ball each strand reaches, in seconds of its present speed, and how slowly it follows
 * changes in speed. The faint strand is longer and lazier than the bright one, so the two drift apart a
 * little as the ball speeds up or slows and the trail reads as flowing rather than as a fixed streak.
 */
const STRANDS = [
  { reach: 0.3, settle: 85 },
  { reach: 0.46, settle: 170 },
] as const;

/**
 * The pointer that shows which station is being browsed: a small, dimly lit deep purple ball like the
 * trains, but purple so it is never mistaken for one. It rides the real track at the list's position, so it
 * glides as the list is dragged or flung and settles with it, overshoot and all. Behind it runs a trail that
 * grows with its speed, always on the side it came from, and draws back in as it comes to rest.
 */
export function Orb({ shape, pos, open, sel, onArrive }: Props) {
  const id = useId();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const deg = useMotionValue(0);
  const strands = useRef<(SVGPathElement | null)[]>([]);
  const fade = useRef<(SVGLinearGradientElement | null)[]>([]);
  const speeds = useRef<number[]>(STRANDS.map(() => 0));
  const heading = useRef<Direction>('south');
  const root = useRef<HTMLSpanElement>(null);
  const body = useRef<HTMLSpanElement>(null);
  /** 0 tucked into the ring, 1 out and showing */
  const presence = useRef(open ? 1 : 0);
  const out = useRef(open);
  const arrived = useRef(onArrive);
  arrived.current = onArrive;

  useAnimationFrame((_, delta) => {
    const at = clampIndex(pos.get());
    const v = pos.getVelocity();
    // The way it is travelling, remembered so the trail stays behind it as it slows to a stop.
    if (Math.abs(v) > 0.2) heading.current = v > 0 ? 'south' : 'north';
    const here = placeOn(shape, at, heading.current, 0);
    x.set(here.x);
    y.set(here.y);
    deg.set(here.deg);

    // Pixels of track in one station, here, to turn a speed in stations a second into a length.
    const a = shape.at(Math.max(0, at - 0.5));
    const b = shape.at(Math.min(shape.stations.length - 1, at + 0.5));
    const perStation = Math.max(2, Math.hypot(b.x - a.x, b.y - a.y));

    // Out while the zoom is open, and on the way home after it closes. Once it is back on its station it goes
    // into the ring: it shrinks to the centre as it fades, and the ring answers with a pulse.
    const home = Math.abs(pos.get() - sel) < 0.15 && Math.abs(v) < 1.2;
    const want = open || !home ? 1 : 0;
    presence.current += (want - presence.current) * (1 - Math.exp(-delta / 120));
    const p = presence.current;
    if (p > 0.9) out.current = true;
    if (out.current && !open && want === 0 && p < 0.55) {
      out.current = false;
      arrived.current();
    }
    if (root.current) root.current.style.opacity = p < 0.01 ? '0' : String(Math.min(1, p * 1.15));
    if (body.current) body.current.style.scale = String(0.25 + 0.75 * p);

    STRANDS.forEach((s, i) => {
      const k = 1 - Math.exp(-delta / s.settle);
      speeds.current[i] += (Math.abs(v) - speeds.current[i]) * k;
      const len = Math.min(REACH, speeds.current[i] * perStation * s.reach);
      const path = strands.current[i];
      if (!path) return;
      // Too short to see: leave it as a point, so a resting ball has no stub.
      path.setAttribute('d', len < 2.5 ? 'M0 0' : trailPath(shape, here, at, heading.current, 0, len));
      fade.current[i]?.setAttribute('x2', String(-Math.max(len, 1)));
    });
  });

  return (
    <m.span ref={root} className="orb" style={{ x, y, rotate: deg }} aria-hidden="true">
      <svg
        className="orb-tail"
        width={REACH}
        height={BEND * 2}
        viewBox={`${-REACH} ${-BEND} ${REACH} ${BEND * 2}`}
        focusable="false"
      >
        <defs>
          {STRANDS.map((_, i) => (
            <linearGradient
              key={i}
              ref={(el) => {
                fade.current[i] = el;
              }}
              id={`${id}-${i}`}
              gradientUnits="userSpaceOnUse"
              x1="0"
              y1="0"
              x2="-1"
              y2="0"
            >
              <stop offset="0" stopColor="var(--purple)" stopOpacity={i === 0 ? 0.95 : 0.4} />
              <stop offset="1" stopColor="var(--purple)" stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {/* The lazier, fainter strand goes underneath, then the bright hairline over it. */}
        {[1, 0].map((i) => (
          <path
            key={i}
            ref={(el) => {
              strands.current[i] = el;
            }}
            className={i === 0 ? 'orb-strand' : 'orb-strand orb-strand-soft'}
            d="M0 0"
            stroke={`url(#${id}-${i})`}
          />
        ))}
      </svg>
      <span ref={body} className="orb-body">
        <span className="orb-halo" />
        <span className="orb-core" />
      </span>
    </m.span>
  );
}
