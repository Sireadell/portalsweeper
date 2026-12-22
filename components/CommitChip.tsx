"use client";
import Link from "next/link";
import { useState } from "react";

// Short form of the public fingerprint for today's board, with copy and a link to check it.
export default function CommitChip({ commit }: { commit: string }) {
  const [copied, setCopied] = useState(false);
  const short = commit.length > 16 ? `${commit.slice(0, 8)}…${commit.slice(-6)}` : commit;
  async function copy() {
    try { await navigator.clipboard.writeText(commit); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  }
  return (
    <div className="mkp-sm">
      <span>Board fingerprint </span>
      <code className="font-mono text-white">{short}</code>
      <span className="mt-1 flex flex-wrap gap-x-5">
        <button type="button" onClick={copy} className="min-h-[44px] font-semibold text-white underline underline-offset-4">{copied ? "Copied" : "Copy"}</button>
        <Link href="/verify" className="inline-flex min-h-[44px] items-center font-semibold text-white underline underline-offset-4">Check a board was fair</Link>
      </span>
    </div>
  );
}
