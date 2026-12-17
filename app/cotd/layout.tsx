import type { Metadata } from "next";

export const metadata: Metadata = { title: "Portal of the day", description: "One shared Portal board for everyone today. One ranked try per wallet; fast ranked clears earn points, and 100 points buy a Portal." };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
