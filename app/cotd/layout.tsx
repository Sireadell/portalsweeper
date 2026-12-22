import type { Metadata } from "next";

export const metadata: Metadata = { title: "Portal of the day", description: "Clear today's board to see who is underneath. One ranked try per wallet, and the 30 fastest clears can earn points." };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
