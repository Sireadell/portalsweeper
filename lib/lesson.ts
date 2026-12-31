// The first-time lesson: one tiny board with a single mine, played one highlighted tap at a time.
export const LESSON_KEY = "portalsweeper:lesson-done";
export const SIZE = 4;
export const MINE = 5;

export type Step = { kind: "dig" | "read" | "flag" | "chord" | "finish"; targets: number[]; opens: number[] };

export const STEPS: Step[] = [
  { kind: "dig", targets: [15], opens: [2, 3, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] },
  { kind: "read", targets: [10], opens: [] },
  { kind: "flag", targets: [MINE], opens: [] },
  { kind: "chord", targets: [9], opens: [4] },
  { kind: "finish", targets: [0, 1], opens: [0, 1] },
];

export function neighbours(i: number): number[] {
  const out: number[] = [];
  for (let r = -1; r <= 1; r++) {
    for (let c = -1; c <= 1; c++) {
      const y = Math.floor(i / SIZE) + r;
      const x = (i % SIZE) + c;
      if ((r || c) && y >= 0 && y < SIZE && x >= 0 && x < SIZE) out.push(y * SIZE + x);
    }
  }
  return out;
}

export const minesAround = (i: number) => (neighbours(i).includes(MINE) ? 1 : 0);

// Anything else that teaches, or a finished game, means this person already knows how to play.
export function knowsHowToPlay(): boolean {
  try { return localStorage.getItem(LESSON_KEY) === "1" || localStorage.getItem("portalsweeper:tips-done") === "1"; } catch { return true; }
}
export function lessonDone(): void {
  try { localStorage.setItem(LESSON_KEY, "1"); } catch { /* storage blocked */ }
}

export const OPEN_EVENT = "portalsweeper:lesson";
export const openLesson = () => window.dispatchEvent(new Event(OPEN_EVENT));
