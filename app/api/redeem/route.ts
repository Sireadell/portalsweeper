import { NextResponse } from "next/server";
import { redeem } from "@/lib/redeem";
import { getKv } from "@/lib/shardKv";
import { portalOwnerOf, sendPortalMint, sendRedeem, shardBalanceOf } from "@/lib/shardChain";
import { pointsMode, redeemEnabled } from "@/lib/mode";
import { logRedeem, pointsOf, refundPoints, spendPoints } from "@/lib/points";
import { utcToday } from "@/lib/salt";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// { address, signature, portal, issuedAt }: the player signed "redeem 1,000 points for Portal N" (free). One issuer transaction does the rest.
export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }
  if (!redeemEnabled()) return NextResponse.json({ error: "Swapping points for a Portal opens soon." }, { status: 503 });
  const kv = getKv();
  const deps = pointsMode()
    ? {
        kv,
        portalOwner: portalOwnerOf,
        shardBalance: (w: string) => pointsOf(kv, w),
        send: sendPortalMint,
        points: { spend: (w: string, n: number) => spendPoints(kv, w, n), refund: (w: string, n: number) => refundPoints(kv, w, n), onDone: (w: string, portal: number) => logRedeem(kv, w, utcToday(), portal) },
      }
    : { kv, portalOwner: portalOwnerOf, shardBalance: shardBalanceOf, send: sendRedeem };
  const out = await redeem(
    deps,
    { address: b.address, signature: b.signature, portal: b.portal, issuedAt: b.issuedAt },
  );
  if (out.ok) return NextResponse.json(out);
  return NextResponse.json({ error: out.error }, { status: out.status });
}
