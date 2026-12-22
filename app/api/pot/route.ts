// How much POT a connected wallet holds on Portaldot. Read only.
import { NextResponse } from "next/server";
import { getApi } from "@/lib/native";
import { formatPot, potAddress } from "@/lib/pot";
import { isWallet } from "@/lib/walletId";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const wallet = new URL(req.url).searchParams.get("address");
  if (!isWallet(wallet)) return NextResponse.json({ error: "A wallet address is needed." }, { status: 400 });
  try {
    const api = await getApi();
    const row = (await api.query.system.account(potAddress(wallet))) as unknown as { data: { free: { toBigInt(): bigint } } };
    return NextResponse.json({ pot: formatPot(row.data.free.toBigInt(), api.registry.chainDecimals[0]) }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Could not read the balance from Portaldot." }, { status: 503 });
  }
}
