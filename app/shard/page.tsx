import RedeemPanel from "@/components/RedeemPanel";

export const metadata = { title: "Points", description: "Earn points by clearing the Portal of the day. 100 points buy one Portal NFT on Portaldot." };

export default function PointsPage() {
  return (
    <main className="page-narrow">
      <p className="eyebrow mt-2">Portalsweeper</p>
      <h1 className="mt-2 text-[32px] font-extrabold tracking-tight text-white sm:text-[40px]">Points</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-text2">
        Clear the Portal of the day with a connected wallet and your points arrive after midnight UTC. Up to 30 of the fastest clears earn points. Save up 100 and swap them for any Portal that is still free.
        Points live in the game, not in your wallet, and have no money value.
      </p>
      <RedeemPanel />
    </main>
  );
}
