import Link from "next/link";
import { Logo } from "./SiteHeader";

const LINKS = [
  ["/cotd", "Daily Board"], ["/try?id=7", "Pick a Portal"], ["/practice", "Quick Play"], ["/challenge", "Play a Friend"], ["/wall", "All 500 Portals"],
  ["/hall", "Past Winners"], ["/shard", "Points"], ["/pot", "Get POT"], ["/verify", "Was It Fair?"], ["/terms", "Terms and Privacy"],
];

export default function SiteFooter() {
  return (
    <footer className="site-foot">
      <div>
        <p><Logo size={24} /><span>Portalsweeper. A daily minesweeper for the 500 Portals on Portaldot.</span></p>
        <nav aria-label="Footer">
          {LINKS.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
        </nav>
      </div>
    </footer>
  );
}
