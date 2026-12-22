import "../maker-pages.css";

export const metadata = { title: "Terms and Privacy", description: "Terms, privacy and cookies for Portalsweeper." };

const PARTS: [string, string[]][] = [
  ["Playing", [
    "Right now you can play Portalsweeper without paying anything.",
    "A wallet is needed only for ranked games, points and playing a friend. Signing a message to show the wallet is yours moves no money.",
  ]],
  ["Points and Portals", [
    "You earn points by playing, and the game keeps track of them.",
    "What points can be used for, how you earn them and what they get you may change.",
    "Points aren't a promise of money or a prize.",
    "Clears that are too fast to be real aren't paid.",
    "Swapping points for a Portal opens when the game says it does.",
  ]],
  ["Changes", [
    "We may update these terms as the game grows. This page always has the latest version.",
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
