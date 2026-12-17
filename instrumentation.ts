// Runs once when the server starts. A setting saved from a Windows file can carry an invisible
// byte-order mark at its start, which breaks every request that sends it (the database token, for one).
// Strip it from every setting so a bad paste can never take the site down.
export function register() {
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === "string" && value.includes("﻿")) process.env[key] = value.replace(/﻿/g, "").trim();
  }
}
