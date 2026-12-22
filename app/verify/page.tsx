import ProofSteps from "@/components/ProofSteps";

export const metadata = { title: "Check a board", description: "Rebuild any past Portalsweeper board in your browser and match it against the fingerprint posted on Portaldot." };

export default function VerifyPage() {
  return (
    <main className="mkp"><div className="mkp-in mkp-s">
      <h1 className="mkp-h1">Check a board was fair</h1>
      <p className="mkp-lead">
        Every board is built from that day's secret. We post its fingerprint on Portaldot each morning. The secret opens 10 minutes after the day ends, at 00:10 UTC, and then your browser can rebuild the board and compare. No wallet needed.
      </p>
      <ProofSteps />
    </div></main>
  );
}
