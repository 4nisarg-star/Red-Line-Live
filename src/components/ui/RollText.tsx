import { Fragment, useLayoutEffect, useRef } from 'react';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
let firstRoll = true;

/**
 * Solari-style letter roll from the Hairline kit. Plays once per mount (remount it with a key to
 * replay), slots are width-locked before animating so nothing shifts, and reduced motion skips it.
 * The parent should carry the accessible name, since the letters here are decorative.
 */
export function RollText({ text }: { text: string }) {
  const root = useRef<HTMLSpanElement>(null);
  const upper = text.toUpperCase();

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const flaps = Array.from(el.querySelectorAll<HTMLElement>('.flap')).map((f) => ({
      f,
      q: f.firstElementChild as HTMLElement,
      target: f.dataset.c ?? '',
    }));
    const N = ALPHABET.length;
    let stopped = false;
    let raf = 0;
    let timer = 0;

    // Lock every slot to its final glyph size, then scramble the letters before the roll starts.
    for (const { f } of flaps) {
      const r = f.getBoundingClientRect();
      f.style.width = `${r.width}px`;
      f.style.height = `${r.height}px`;
    }
    for (const { q, target } of flaps) {
      q.textContent = ALPHABET[(Math.max(0, ALPHABET.indexOf(target)) + 18) % N];
      q.style.opacity = '0.6';
    }

    const run = (fl: (typeof flaps)[number], i: number) => {
      const ti = Math.max(0, ALPHABET.indexOf(fl.target));
      const steps = 9 + ((ti + 5) % 7);
      let n = 0;
      let idx = (ti - steps + N * 10) % N;
      const start = performance.now();
      const delay = i * 40;
      const dur = 280 + steps * 14;
      const frame = (now: number) => {
        if (stopped) return;
        const t = now - start - delay;
        if (t < 0) {
          raf = requestAnimationFrame(frame);
          return;
        }
        const p = Math.min(1, t / dur);
        const e = 1 - Math.pow(1 - p, 3);
        const want = Math.floor(e * steps);
        while (n < want) {
          idx = (idx + 1) % N;
          fl.q.textContent = ALPHABET[idx];
          n++;
        }
        fl.q.style.transform = `translateY(${-(e * steps - want) * 10}%)`;
        fl.q.style.opacity = (0.6 + 0.4 * p).toFixed(3);
        if (p >= 1) {
          fl.q.textContent = fl.target;
          fl.q.style.transform = 'none';
          fl.q.style.opacity = '1';
          return;
        }
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    };

    // The very first roll waits for the intro reveal; later ones start straight away.
    timer = window.setTimeout(
      () => {
        firstRoll = false;
        flaps.forEach((fl, i) => run(fl, i));
      },
      firstRoll ? 350 : 0,
    );

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      for (const { f, q, target } of flaps) {
        q.textContent = target;
        q.style.transform = 'none';
        q.style.opacity = '1';
        f.style.width = '';
        f.style.height = '';
      }
    };
  }, [upper]);

  const words = upper.split(' ');
  return (
    <span ref={root} className="roll">
      {words.map((w, wi) => (
        <Fragment key={wi}>
          <span className="sw" aria-hidden="true">
            {Array.from(w).map((c, i) => (
              <span className="flap" data-c={c} key={i}>
                <span className="q">{c}</span>
              </span>
            ))}
          </span>
          {wi < words.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </span>
  );
}
