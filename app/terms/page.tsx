import "../maker-pages.css";

export const metadata = { title: "Terms and Privacy", description: "Terms, privacy and cookies for Portalsweeper." };

const PARTS: [string, string[]][] = [
  ["Playing", [
    "Portalsweeper is free to play. You don't need POT or any other coin.",
    "A wallet is only needed for ranked games, points and playing a friend. Signing a message to prove the wallet is yours is free and moves no money.",
  ]],
  ["Points and Portals", [
    "Points are kept by the game. They have no money value and can't be sold or swapped for money.",
    "Clears that are too fast to be real aren't paid.",
    "Swapping points for a Portal opens only when the game says it does. Rules and prizes can change.",
  ]],
  ["Other services", [
    "Your wallet and the iBridge bridge are run by others. Portalsweeper never handles a bridge transfer. A transfer on a blockchain can't be undone.",
    "The game is provided as it is, and it may be offline or change at times.",
  ]],
  ["Privacy", [
    "The game keeps your wallet address, your username and friends if you add them, your game results and moves, and your points.",
    "Ranked results can be seen by everyone, and so can a game you choose to broadcast. Anything written to Portaldot is public and stays there.",
    "To count who is watching a live game, we use a scrambled form of the viewer's internet address for that day.",
    "Ask us on X at @portalsweeper to remove your username and friends list.",
  ]],
  ["Cookies", [
    "We don't use advertising or tracking cookies.",
    "Your browser stores your saved games, your settings and the fact that you accepted these terms, so the game works when you come back.",
  ]],
];

export default function TermsPage() {
  return (
    <main className="mkp">
      <div className="mkp-in mkp-s">
        <h1 className="mkp-h1">Terms and Privacy</h1>
        {PARTS.map(([title, lines]) => (
          <section key={title} className="mt-9">
            <h2 className="mkp-h2">{title}</h2>
            {lines.map((l) => <p key={l} className="mkp-p mt-3">{l}</p>)}
          </section>
        ))}
      </div>
    </main>
  );
}
