"use client";

// The home page board playing itself: tiles open with real numbers until a picture shows,
// then the cloth is laid back. The picture is never today's maker.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { makerArt, type Maker } from "@/lib/makers";

const COLS = 8;
const ROWS = 10;
const REPEAT = 4; // the cloth repeats every four tiles
const MINES = new Set([15, 18, 24, 28, 32, 36, 40, 48, 52, 60, 77]);
const TAPS = [13, 75, 79, 44, 7]; // the first one opens near the top, which short phones show
const FLAGS: Record<number, number[]> = { 0: [18, 28], 2: [36, 52, 60], 3: [15, 24] }; // planted after that tap

const near = (i: number) => {
  const r = Math.floor(i / COLS);
  const c = i % COLS;
  const out: number[] = [];
  for (let y = Math.max(0, r - 1); y <= Math.min(ROWS - 1, r + 1); y++)
    for (let x = Math.max(0, c - 1); x <= Math.min(COLS - 1, c + 1); x++) if (y !== r || x !== c) out.push(y * COLS + x);
  return out;
};
export const DEMO_NUMBERS = Array.from({ length: COLS * ROWS }, (_, i) => near(i).filter((j) => MINES.has(j)).length);

type Step = { open: Map<number, number>; flags: Set<number>; clear: boolean; wait: number };

// Every frame of one round, worked out once.
export function demoSteps(): Step[] {
  const open = new Map<number, number>(); // tile to its delay, so a gap opens outwards from the tap
  const flags = new Set<number>();
  const steps: Step[] = [{ open: new Map(), flags: new Set(), clear: false, wait: 1800 }];
  TAPS.forEach((tap, n) => {
    let ring = [tap];
    for (let depth = 0; ring.length; depth++) {
      const next: number[] = [];
      for (const i of ring) {
        if (open.has(i) || MINES.has(i)) continue;
        open.set(i, depth * 70);
        if (DEMO_NUMBERS[i] === 0) next.push(...near(i));
      }
      ring = next;
    }
    steps.push({ open: new Map(open), flags: new Set(flags), clear: false, wait: 1100 });
    if (FLAGS[n]) {
      FLAGS[n].forEach((i) => flags.add(i));
      steps.push({ open: new Map(open), flags: new Set(flags), clear: false, wait: 700 });
    }
  });
  steps.push({ open: new Map(open), flags: new Set(flags), clear: true, wait: 4200 });
  return steps;
}

export function DemoBoard({ maker }: { maker: Maker }) {
  const steps = useMemo(demoSteps, []);
  const [at, setAt] = useState(0);
  const [ready, setReady] = useState(false);
  const [seen, setSeen] = useState(true);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Anyone who asked for less motion keeps the covered board.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const art = new Image();
    art.onload = () => setReady(true);
    art.src = makerArt(maker);
    return () => { art.onload = null; };
  }, [maker]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let onScreen = true;
    const update = () => setSeen(onScreen && !document.hidden);
    const watch = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; update(); });
    watch.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => { watch.disconnect(); document.removeEventListener("visibilitychange", update); };
  }, []);

  useEffect(() => {
    if (!ready || !seen) return;
    const t = setTimeout(() => setAt((n) => n + 1), steps[at % steps.length].wait);
    return () => clearTimeout(t);
  }, [ready, seen, at, steps]);

  const step = steps[at % steps.length];
  const round = Math.floor(at / steps.length); // new tiles each round, so the whole cloth is laid again
  return (
    <div ref={ref} className="mkh-board mkh-demo" data-clear={step.clear || undefined} role="img"
      aria-label="An example round clearing itself. It is not today's picture."
      style={{ "--demo-art": `url(${makerArt(maker)})` } as CSSProperties}>
      {DEMO_NUMBERS.map((n, i) => {
        const open = step.open.get(i);
        const flag = step.flags.has(i);
        return (
          <i key={`${round}-${i}`} className={`mkh-tile${open !== undefined ? " mkh-open" : ""}${flag ? " mkh-flag" : ""}`} data-n={open !== undefined ? n : undefined}
            style={{ "--d": `${(i % COLS + Math.floor(i / COLS)) * 45}ms`, "--o": `${open ?? 0}ms`, backgroundPosition: open !== undefined ? undefined : `0 0, ${((i % COLS) % REPEAT) / (REPEAT - 1) * 100}% ${(Math.floor(i / COLS) % REPEAT) / (REPEAT - 1) * 100}%` } as CSSProperties}>
            {open !== undefined && n > 0 ? n : flag ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v18" stroke="#3B2A18" strokeWidth="2.4" strokeLinecap="round" /><path d="M8 4l11 4.5L8 13z" fill="#C2341D" /></svg> : null}
          </i>
        );
      })}
      {ready && <span className="mkh-demo-tag">Example. Today&apos;s stays hidden.</span>}
    </div>
  );
}
