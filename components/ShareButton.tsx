"use client";
import { useEffect, useRef, useState } from "react";
import { cardPath, darePath, dareText, dayIsOver, makerInText, pagePath, shareText, xPostUrl, type Replay, type ShareParams } from "@/lib/share";

// Share the win. Where the device has its own share sheet the picture goes straight into it, otherwise the link is
// copied. Post on X, Copy link and Save picture sit underneath.
export default function ShareButton({ params, replay }: { params: ShareParams; replay?: Replay | null; name?: string; cols?: number; rows?: number }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const card = useRef<Promise<File> | null>(null);
  const over = dayIsOver(params.date);
  const { token, date, time } = params;

  function getCard(): Promise<File> {
    card.current ??= fetch(cardPath({ token, date, time }))
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error("card"))))
      .then((b) => new File([b], `portalsweeper-${token}-${date}.jpg`, { type: b.type || "image/jpeg" }));
    card.current.catch(() => { card.current = null; });
    return card.current;
  }

  // Fetched ahead of time: phones only open the share sheet if it follows the tap at once.
  useEffect(() => {
    card.current = null;
    void getCard().catch(() => { /* asked for again on the tap */ });
  }, [token, date, time]); // eslint-disable-line react-hooks/exhaustive-deps

  const link = () => window.location.origin + pagePath(params, replay);

  async function copy() {
    setNote((await copied(link())) ? "Link copied. Paste it anywhere and the picture shows up." : link());
  }

  async function share() {
    setNote("");
    if (typeof navigator.share !== "function") return copy();
    setBusy(true);
    try {
      const text = shareText(params);
      const file = await getCard().catch(() => null);
      if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: `${text} ${link()}` });
      else await navigator.share({ text, url: link() });
    } catch (e) {
      // Closing the share sheet is a choice, not a problem.
      if (!(e instanceof DOMException && e.name === "AbortError")) await copy();
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setNote("");
    try {
      const file = await getCard();
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setNote("Picture saved.");
    } catch {
      setNote("Could not make the picture just now. Try again.");
    }
  }

  return (
    <div className="mkr-share">
      <button type="button" className="mkr-btn mkr-first" onClick={share} disabled={busy}>Share the picture</button>
      <div className="mkr-links">
        <button type="button" onClick={() => window.open(xPostUrl(shareText(params), link()), "_blank", "noopener")}>Post on X</button>
        <button type="button" onClick={copy}>Copy link</button>
        <button type="button" onClick={save}>Save picture</button>
      </div>
      <p className="mkr-small" role="status">
        {note || (over ? "" : `No spoilers: the shared picture stays covered until midnight UTC. Then it shows ${makerInText(token)}.`)}
      </p>
    </div>
  );
}

async function copied(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// Sends a friend this exact board with the time to beat. No wallet on either side.
export function DareButton({ token, replay, seconds }: { token: number; replay: Replay; seconds: number }) {
  const [note, setNote] = useState("");
  async function dare() {
    const url = window.location.origin + darePath(token, replay, seconds);
    const text = dareText(token, seconds);
    setNote("");
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text, url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    setNote((await copied(`${text} ${url}`)) ? "Copied. Send it to a friend and they get this same board." : url);
  }
  return (
    <>
      <button type="button" className="mkr-btn mkr-quiet" onClick={dare}>Share This Board</button>
      {note && <p className="mkr-small mkr-dare-note" role="status">{note}</p>}
    </>
  );
}
