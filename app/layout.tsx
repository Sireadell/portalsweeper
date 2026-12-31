import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import ConsentBar from "@/components/ConsentBar";
import Lesson from "@/components/Lesson";
import WalletPicker from "@/components/WalletPicker";
import "./globals.css";
import "./maker-game.css";
import "./maker-home.css";
import "./maker-result.css";
import "./maker-pages.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const body = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });

const ORIGIN = process.env.NEXT_PUBLIC_SITE_URL ?? "https://portalsweeper.vercel.app";
const TITLE = "Portalsweeper: clear the board, meet the maker";
const DESCRIPTION =
  "A daily minesweeper for the 500 Portals on Portaldot. The board is covered in a Nigerian maker's own material, and clearing it shows who is underneath. One ranked try a day, and the 30 fastest clears can earn points.";

export const metadata: Metadata = {
  metadataBase: new URL(ORIGIN),
  title: { default: TITLE, template: "%s | Portalsweeper" },
  description: DESCRIPTION,
  applicationName: "Portalsweeper",
  openGraph: { type: "website", siteName: "Portalsweeper", title: TITLE, description: DESCRIPTION, url: "/" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#131110" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <SiteHeader />
        <div className="flex-1">{children}</div>
        <SiteFooter />
        <WalletPicker />
        <Lesson />
        <ConsentBar />
      </body>
    </html>
  );
}
