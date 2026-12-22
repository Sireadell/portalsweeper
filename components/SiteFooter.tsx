import Link from "next/link";
import { Logo } from "./SiteHeader";

const LINKS = [
  ["/cotd", "Portal of the day"], ["/try?id=7", "Try a Portal"], ["/practice", "Practice"], ["/challenge", "Race a friend"], ["/wall", "Collection"],
  ["/hall", "Past winners"], ["/shard", "Points"], ["/verify", "Check a board was fair"],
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
