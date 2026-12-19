import type { MotionValue } from 'motion/react';
import { motionValue, springValue, useAnimationFrame, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { forward, observe, reckon, type Track } from '../lib/glide';
import { fractionalIndex } from '../lib/line';
import type { Direction, Train } from '../lib/types';

/** One running train, as the map and the zoom draw it. */
export interface Runner {
  run: string;
  direction: Direction;
  delayed: boolean;
  /** Where the train is right now, as a fractional station index (0 is Howard). It changes every frame. */
  pos: MotionValue<number>;
}

/**
 * A soft, critically damped spring. It follows the dead-reckoned position, so a correction from a fresh
 * update is absorbed over about a second instead of stepping, and the rest thresholds are tiny because a
 * train covers only a few thousandths of a station a second.
 */
const SPRING = { stiffness: 30, damping: 11, restDelta: 5e-5, restSpeed: 5e-5 };

interface Entry {
  track: Track;
  /** The dead-reckoned position, set every frame */
  src: MotionValue<number>;
  /** The spring that follows it, which is what gets drawn */
  pos: MotionValue<number>;
}

/**
 * Keeps one smooth position per running train, shared by everything that draws trains.
 *
 * Each batch from the feed updates a train's speed (lib/glide). Between batches a frame loop sets where the
 * train should be by now, and a spring turns that into the motion on screen. Positions live in motion
 * values, so a frame moves the dots without re-rendering React. The list itself changes only when a batch
 * arrives, and trains that drop out of the feed leave it, which lets the map play their exit.
 */
export function useFleet(trains: Train[] | null | undefined): Runner[] {
  const reduced = useReducedMotion();
  const [list, setList] = useState<Runner[]>([]);
  const store = useRef(new Map<string, Entry>());

  useEffect(() => {
    if (!trains) return;
    const t = Date.now();
    const next = new Map<string, Entry>();

    for (const tr of trains) {
      const obs = { run: tr.run, direction: tr.direction, delayed: tr.delayed, at: fractionalIndex(tr.lat) };
      const had = store.current.get(tr.run);
      const { track, jump } = observe(had?.track, obs, t);
      const here = reckon(track, t);

      let entry = had;
      if (!entry) {
        const src = motionValue(here);
        entry = { track, src, pos: reduced ? src : springValue(src, SPRING) };
      } else {
        entry.track = track;
      }
      if (jump) {
        // A new train, or one that turned round: it appears where it is rather than travelling there.
        entry.src.jump(here);
        if (entry.pos !== entry.src) entry.pos.jump(here);
      }
      next.set(tr.run, entry);
    }

    // A train that left the feed stops where it is while its exit plays.
    for (const [run, e] of store.current) if (!next.has(run)) e.pos.stop();

    store.current = next;
    setList([...next.values()].map((e) => ({ run: e.track.run, direction: e.track.direction, delayed: e.track.delayed, pos: e.pos })));
  }, [trains, reduced]);

  useAnimationFrame(() => {
    const t = Date.now();
    for (const e of store.current.values()) e.src.set(forward(e.src.get(), reckon(e.track, t), e.track.direction));
  });

  return list;
}
