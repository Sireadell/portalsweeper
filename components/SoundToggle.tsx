"use client";
import { Ico } from "./Board";

// Small mute button. The choice is remembered by the parent through lib/sound.
export default function SoundToggle({ muted, onToggle }: { muted: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={muted}
      aria-label={muted ? "Sound is off. Turn sound on" : "Sound is on. Mute sound"}
      onClick={onToggle}
      className="mkg-soft"
    >
      <Ico name={muted ? "mute" : "sound"} /> {muted ? "Sound off" : "Sound on"}
    </button>
  );
}
