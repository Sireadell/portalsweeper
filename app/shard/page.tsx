import RedeemPanel from "@/components/RedeemPanel";

export const metadata = { title: "Points", description: "Clear the Portal of the day and finish in the fastest 30 to earn points." };

export default function PointsPage() {
  return (
    <main className="mkp">
      <div className="mkp-in mkp-s">
        <h1 className="mkp-h1">Points</h1>
        <p className="mkp-lead">
          Clear the Portal of the day with a connected wallet. The 30 fastest clears earn points, added after midnight UTC. The game keeps your points. They aren&apos;t in your wallet and have no money value.
        </p>
        <RedeemPanel />
      </div>
    </main>
  );
}
