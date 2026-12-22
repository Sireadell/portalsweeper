import PotPanel from "@/components/PotPanel";

export const metadata = { title: "Get POT", description: "Bring POT to Portaldot with iBridge and check that it arrived." };

export default function PotPage() {
  return (
    <main className="mkp">
      <div className="mkp-in mkp-s">
        <h1 className="mkp-h1">Get POT</h1>
        <p className="mkp-lead">POT is Portaldot&apos;s own coin. Every Portalsweeper game is free, so you don&apos;t need any to play.</p>
        <PotPanel />
      </div>
    </main>
  );
}
