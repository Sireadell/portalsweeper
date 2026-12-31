import { CONSENT_COOKIE } from "@/lib/consent";

export function POST() {
  return new Response(null, { status: 204, headers: { "Set-Cookie": CONSENT_COOKIE } });
}
