// Placeholder while a Portal loads: a board-shaped card that gently pulses.
export default function BoardSkeleton({ text = "Picking a Portal…" }: { text?: string }) {
  return (
    <div className="mkg-skel" role="status">
      <p>{text}</p>
      <div aria-hidden />
    </div>
  );
}
