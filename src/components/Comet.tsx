import { useCallback, type CSSProperties } from 'react';

/** The road the tail's box covers: 80 px back from the train, and 48 px across for bends. */
const TAIL_W = 80;
const TAIL_H = 48;

interface Props {
  /** Staggers the slow breathing of the halo, so a whole line of trains does not pulse in step */
  seed?: string;
  /**
   * Gets the tail's path once it exists (and null when it goes), for a map that bends the tail along
   * the track every frame. Without it the tail is a straight line, which is right for the zoomed list.
   */
  onTail?: (path: SVGPathElement | null) => void;
}

/**
 * A train as the maps draw it: a small glowing dot with a tail streaming out behind it. It is drawn
 * pointing along +x, so the tail runs to -x, and is turned by whatever places it. How it looks lives in
 * CSS (see .comet in board.css).
 */
export function Comet({ seed = '', onTail }: Props) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 997;
  const ref = useCallback(
    (svg: SVGSVGElement | null) => onTail?.(svg ? svg.querySelector('path') : null),
    [onTail],
  );
  return (
    <span className="comet" style={{ '--breath': `${-((h % 26) / 10)}s` } as CSSProperties} aria-hidden="true">
      <svg
        ref={ref}
        className="comet-tail"
        width={TAIL_W}
        height={TAIL_H}
        viewBox={`${-TAIL_W} ${-TAIL_H / 2} ${TAIL_W} ${TAIL_H}`}
        focusable="false"
      >
        <path d={`M0 0H${-TAIL_W}`} />
      </svg>
      <span className="comet-halo" />
      <span className="comet-core" />
    </span>
  );
}
