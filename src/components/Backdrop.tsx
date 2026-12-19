import { useMemo } from 'react';
import { backdropPaths, type Tier } from '../lib/chicago';
import type { Shape } from '../lib/shape';

interface Props {
  shape: Shape;
  /** Which street tiers to draw. A map of the whole line only has room for the big ones. */
  tiers: Tier[];
}

/**
 * A faint grey Chicago behind the track: the lake, the rivers and the streets, drawn with the same
 * projection as the track so the line lies where it really runs. It only gives the line somewhere
 * to be, so everything about it is quiet and it fades out toward the edges of its box.
 */
export function Backdrop({ shape, tiers }: Props) {
  const key = tiers.join();
  const d = useMemo(() => backdropPaths(shape.project, shape.w, shape.h, tiers), [shape, key]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <svg className="backdrop" width={shape.w} height={shape.h} viewBox={`0 0 ${shape.w} ${shape.h}`} aria-hidden="true">
      <path className="bd-lake" d={d.lake} />
      <path className="bd-c3" d={d.c3} />
      <path className="bd-c2" d={d.c2} />
      <path className="bd-riv" d={d.riv} />
      <path className="bd-c1" d={d.c1} />
    </svg>
  );
}
