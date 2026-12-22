"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const KEY = "ps-terms-ok";

// Shown once. Nothing is blocked while it is open.
export default function ConsentBar() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try { setShow(localStorage.getItem(KEY) !== "1"); } catch { setShow(false); }
  }, []);
  if (!show) return null;
  const accept = () => {
    try { localStorage.setItem(KEY, "1"); } catch { /* private window: just close it */ }
    setShow(false);
  };
  return (
    <div className="consent" role="region" aria-label="Terms and privacy">
      <p>Playing means you agree to our <Link href="/terms">terms, privacy and cookies</Link>.</p>
      <button type="button" onClick={accept}>Accept</button>
    </div>
  );
}
