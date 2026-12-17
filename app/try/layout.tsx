import type { Metadata } from "next";

export const metadata: Metadata = { title: "Practice", description: "Play any of the 500 Portals right now. No wallet. Each Portal's traits change the rules of its board." };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
