"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { hasAccepted, saveAccepted } from "@/lib/consent";

// Shown once per browser. Nothing is blocked while it is open.
export default function ConsentBar() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (hasAccepted()) saveAccepted();
    else setShow(true);
    // Accepted in another tab, or on a page you came back to with the Back button.
    const recheck = () => { if (hasAccepted()) setShow(false); };
    const events = ["storage", "pageshow", "focus"];
    events.forEach((e) => window.addEventListener(e, recheck));
    return () => events.forEach((e) => window.removeEventListener(e, recheck));
  }, []);
  if (!show) return null;
  const accept = () => {
    saveAccepted();
    setShow(false);
  };
  return (
    <div className="consent" role="region" aria-label="Terms and privacy">
      <p>Playing means you agree to our <Link href="/terms">terms, privacy and cookies</Link>.</p>
      <button type="button" onClick={accept}>Accept</button>
    </div>
  );
}
