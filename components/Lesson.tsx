"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MINE, OPEN_EVENT, SIZE, STEPS, knowsHowToPlay, lessonDone, minesAround, type Step } from "@/lib/lesson";

const TEXT: Record<Step["kind"] | "done", [string, string]> = {
  dig: ["Dig a tile", "Tap the lit tile to see what's under it."],
  read: ["Read the number", "This 1 means one mine is touching it. Only one covered tile touches it, so that's the mine. Tap the 1."],
  flag: ["Flag the mine", "Hold the lit tile to put a flag on it. On a computer, right-click it."],
  chord: ["Open the rest", "That 1 has its flag now. Tap the lit number to open everything else around it."],
  finish: ["Your turn", "Dig the last safe tiles."],
  done: ["You're ready", "Dig every safe tile to win. Hit a mine and the game is over."],
};

// Shown once, the first time someone reaches the Daily Board, and again from "How to play".
export default function Lesson() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState<number[]>([]);
  const [flagged, setFlagged] = useState(false);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);

  const begin = () => { setAt(0); setShown([]); setFlagged(false); setOpen(true); };
  useEffect(() => {
    window.addEventListener(OPEN_EVENT, begin);
    return () => window.removeEventListener(OPEN_EVENT, begin);
  }, []);
  useEffect(() => { if (path === "/cotd" && !knowsHowToPlay()) begin(); }, [path]);

  const close = () => { lessonDone(); setOpen(false); };
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  if (!open) return null;
  const step: Step | undefined = STEPS[at];
  const [title, line] = TEXT[step?.kind ?? "done"];
  const lit = (i: number) => !!step && step.targets.includes(i) && !(step.kind === "finish" && shown.includes(i));

  const letGo = () => { if (hold.current) clearTimeout(hold.current); hold.current = null; };
  const flag = () => {
    letGo();
    if (step?.kind !== "flag") return;
    setFlagged(true);
    setAt(at + 1);
  };
  const tap = (i: number, byKeyboard: boolean) => {
    if (!step || !lit(i)) return;
    if (step.kind === "flag") { if (byKeyboard) flag(); return; }
    const now = [...shown, ...(step.kind === "finish" ? [i] : step.opens)];
    setShown(now);
    if (step.kind !== "finish" || step.targets.every((t) => now.includes(t))) setAt(at + 1);
  };

  return (
    <div className="mkp-shade lesson-shade">
      <div role="dialog" aria-modal="true" aria-labelledby="lesson-title" className="mkp-dialog">
        <h2 id="lesson-title" className="mkp-h2">{title}</h2>
        <p className="mkp-p mt-2 lesson-line" role="status">{line}</p>
        <div className="lesson-grid">
          {Array.from({ length: SIZE * SIZE }, (_, i) => {
            const up = shown.includes(i);
            const mine = i === MINE && flagged;
            return (
              <button key={i} type="button" className="lesson-tile" data-open={up} data-lit={lit(i)}
                aria-label={mine ? "Flagged tile" : up ? `Open tile, ${minesAround(i)}` : "Covered tile"}
                onClick={(e) => tap(i, e.detail === 0)}
                onPointerDown={() => { if (step?.kind === "flag" && lit(i)) hold.current = setTimeout(flag, 350); }}
                onPointerUp={letGo} onPointerLeave={letGo} onPointerCancel={letGo}
                onContextMenu={(e) => { e.preventDefault(); if (step?.kind === "flag" && lit(i) && !flagged) flag(); }}>
                {mine ? "🚩" : up && minesAround(i) ? "1" : ""}
              </button>
            );
          })}
        </div>
        {step
          ? <button type="button" className="mkp-btn2 mkp-wide" onClick={close}>Skip</button>
          : <button type="button" autoFocus className="mkp-btn mkp-wide" onClick={close}>Start playing</button>}
      </div>
    </div>
  );
}
