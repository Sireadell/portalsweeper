import type { Metadata } from "next";
import FriendsPanel from "@/components/FriendsPanel";

export const metadata: Metadata = { title: "Friends", description: "Pick a username, add friends and send them a race." };

export default function FriendsPage() {
  return <main className="mkp"><div className="mkp-in"><FriendsPanel /></div></main>;
}
