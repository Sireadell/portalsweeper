// The Accept click is kept in two places, so losing one does not bring the terms bar back.
export const CONSENT_KEY = "ps-terms-ok";
export const CONSENT_MAX_AGE = 400 * 24 * 60 * 60; // the longest a browser keeps a cookie; renewed on every visit
export const CONSENT_COOKIE = `${CONSENT_KEY}=1; Path=/; Max-Age=${CONSENT_MAX_AGE}; SameSite=Lax; Secure`;

export function hasAccepted(): boolean {
  try { if (localStorage.getItem(CONSENT_KEY) === "1") return true; } catch { /* storage blocked */ }
  return document.cookie.split("; ").includes(`${CONSENT_KEY}=1`);
}

export function saveAccepted(): void {
  try { localStorage.setItem(CONSENT_KEY, "1"); } catch { /* storage full or blocked, the cookie still holds it */ }
  document.cookie = CONSENT_COOKIE;
  // Safari drops what a page saves itself after a week away, but keeps a cookie the server sends.
  fetch("/api/consent", { method: "POST", keepalive: true }).catch(() => { /* saved in the browser already */ });
}
