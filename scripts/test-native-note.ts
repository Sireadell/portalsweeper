// Tries the native daily note on the network named in lib/native (the testnet now): posts one note, then reads it back.
// Look first (sends nothing, free):  npx tsx scripts/test-native-note.ts
// Really send one note:              npx tsx scripts/test-native-note.ts --yes
// The sending wallet is env NOTE_POSTER_MNEMONIC, or the issuer key (ISSUER_MNEMONIC) when that is not set. Never printed.
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { dailyCommit, utcToday } from "../lib/salt";

const envFile = path.join(process.cwd(), ".env.local");
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].trim().replace(/^"(.*)"$/, "$1");
  }
}

const yes = process.argv.includes("--yes");

async function main() {
  const { Keyring } = await import("@polkadot/keyring");
  const { cryptoWaitReady } = await import("@polkadot/util-crypto");
  const { getApi } = await import("../lib/native");
  const { postNativeNote, readNativeNote } = await import("../lib/nativeNote");

  const mnemonic = process.env.NOTE_POSTER_MNEMONIC ?? process.env.ISSUER_MNEMONIC;
  if (!mnemonic) throw new Error("Set NOTE_POSTER_MNEMONIC or ISSUER_MNEMONIC first.");
  await cryptoWaitReady();
  const pair = new Keyring({ type: "sr25519", ss58Format: 42 }).addFromUri(mnemonic.trim());
  const api = await getApi();
  const decimals = api.registry.chainDecimals[0] ?? 14;
  const fmt = (v: { toString(): string }) => (Number(v.toString()) / 10 ** decimals).toFixed(4);

  const ri = process.argv.indexOf("--read");
  if (ri >= 0) {
    const back = await readNativeNote(api, process.argv[ri + 1], Number(process.argv[ri + 2]));
    console.log(back ? `Found. Sender ${back.sender}. Text ${back.text}` : "No remark at that spot.");
    return;
  }
  const text = dailyCommit(utcToday());
  const tx = api.tx.system.remarkWithEvent(text);
  const info = await tx.paymentInfo(pair);
  const free = ((await api.query.system.account(pair.address)) as unknown as { data: { free: { toString(): string } } }).data.free;
  console.log(`Network: ${api.runtimeChain.toString()}. Sender ${pair.address} holds ${fmt(free)}. Fee about ${fmt(info.partialFee)}.\nNote text (today's fingerprint): ${text}`);
  if (!yes) {
    console.log("Dry run: nothing was sent. Add --yes to send one note.");
    return;
  }
  const note = await postNativeNote(api, pair, text);
  console.log(`Posted in block ${note.blockNumber} (${note.blockHash}), position ${note.index}.`);
  const back = await readNativeNote(api, note.blockHash, note.index);
  console.log(back && back.text === text ? `Read back OK. Sender ${back.sender}. The text matches.` : `Read back did NOT match: ${JSON.stringify(back)}`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  })
  .then(() => process.exit(process.exitCode ?? 0));
