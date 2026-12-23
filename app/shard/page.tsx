import Link from "next/link";
import RedeemPanel from "@/components/RedeemPanel";

export const metadata = { title: "Points", description: "Clear the Daily Board and finish in the fastest 30 to earn points." };

export default function PointsPage() {
  return (
    <main className="mkp">
      <div className="mkp-in mkp-s">
        <h1 className="mkp-h1">Points</h1>
        <p className="mkp-lead">
          Clear the Daily Board with a connected wallet. The 30 fastest clears earn points, added after midnight UTC. The game keeps your points for you.
        </p>
        <ol className="mkp-list mt-5">
          <li><span><b>1. Get a wallet</b><small>Portaldot Wallet, MetaMask, SubWallet or Talisman, as a browser add-on. On a phone, open this site inside your wallet app&apos;s browser.</small></span></li>
          <li><span><b>2. Open the Daily Board and press Play for Points</b><small>Pick your wallet. Press Play for Points again and sign one message. Signing is free: no POT, no gas, no transaction.</small></span></li>
          <li><span><b>3. Clear it fast</b><small>One ranked try a day. Quick Play, Pick a Portal and the free Play button never earn points.</small></span></li>
        </ol>
        <p className="mkp-p mt-4">You don&apos;t need any POT, and there is nothing to stake. POT stakes on friend races ran on testnet only and are off on mainnet.</p>
        <Link href="/cotd" className="mkp-btn mt-5">Play for Points</Link>
        <RedeemPanel />
      </div>
    </main>
  );
}
