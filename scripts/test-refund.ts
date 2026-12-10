// Refund test on the testnet: put a tiny contract with a close switch on the chain, close it, remove its code, and
// report the wallet balance at each step, so we can see how much of the deposit comes back.
// Look first (sends nothing, free):  npx tsx scripts/test-refund.ts
// Really run all three steps:        npx tsx scripts/test-refund.ts --yes
// The paying wallet is the issuer key (env ISSUER_MNEMONIC or .env.local), never printed.
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const envFile = path.join(process.cwd(), ".env.local");
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].trim().replace(/^"(.*)"$/, "$1");
  }
}
const yes = process.argv.includes("--yes");
const solc = createRequire(import.meta.url)("solc");

// A random number is baked in so the code is new to the chain (the same code would be charged less and spoil the test).
const probe = BigInt("0x" + [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join(""));
const source = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
interface ISystem { function terminate(address beneficiary) external; }
contract RefundProbe {
    address immutable owner;
    uint256 constant PROBE = ${probe};
    constructor() { owner = msg.sender; }
    function close() external {
        require(msg.sender == owner);
        ISystem(0x0000000000000000000000000000000000000900).terminate(msg.sender);
    }
    function probe() external pure returns (uint256) { return PROBE; }
}`;

function compile(): `0x${string}` {
  const out = JSON.parse(
    solc.compile(JSON.stringify({ language: "Solidity", sources: { "x.sol": { content: source } }, settings: { optimizer: { enabled: true, runs: 1 }, evmVersion: "paris", metadata: { appendCBOR: false }, outputSelection: { "*": { "*": ["evm.bytecode.object"] } } } })),
  );
  if (out.errors?.some((e: { severity: string }) => e.severity === "error")) throw new Error(out.errors[0].formattedMessage);
  return `0x${out.contracts["x.sol"].RefundProbe.evm.bytecode.object}`;
}

async function main() {
  const { Keyring } = await import("@polkadot/keyring");
  const { cryptoWaitReady } = await import("@polkadot/util-crypto");
  const { blake2AsHex } = await import("@polkadot/util-crypto");
  const { getApi } = await import("../lib/native");
  const mnemonic = process.env.ISSUER_MNEMONIC;
  if (!mnemonic) throw new Error("ISSUER_MNEMONIC is not set.");
  await cryptoWaitReady();
  const payer = new Keyring({ type: "sr25519", ss58Format: 42 }).addFromUri(mnemonic.trim());
  const api = await getApi();
  const dec = api.registry.chainDecimals[0] ?? 14;
  const f = (v: { toString(): string } | bigint) => (Number(v.toString()) / 10 ** dec).toFixed(4);
  const bal = async () => {
    const a = (await api.query.system.account(payer.address)) as unknown as { data: { free: bigint; reserved: bigint } };
    const free = BigInt(a.data.free.toString());
    const reserved = BigInt(a.data.reserved.toString());
    return { free, reserved, total: free + reserved };
  };
  const show = async (label: string) => {
    const b = await bal();
    console.log(`${label}: free ${f(b.free)}, held ${f(b.reserved)}, total ${f(b.total)} tPOT`);
    return b;
  };

  const code = compile();
  const codeHash = blake2AsHex(code.slice(0, 2) + code.slice(2), 256);
  console.log(`Probe contract: ${(code.length - 2) / 2} bytes. Network ${api.runtimeChain.toString()}.`);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dry: any = await api.call.reviveApi.instantiate(payer.address, 0, null, null, { Upload: code }, "0x", null);
  if (!dry.result.isOk) throw new Error(`Dry run refused: ${dry.result.toString().slice(0, 200)}`);
  const deposit = dry.storageDeposit.isCharge ? BigInt(dry.storageDeposit.asCharge.toString()) : 0n;
  console.log(`Dry run: deposit about ${f(deposit)} tPOT.`);
  const before = await show("Before");
  if (!yes) return console.log("Dry run: nothing was sent. Add --yes to run deploy, close and remove-code.");
  if (before.free < deposit * 2n) throw new Error("Not enough free tPOT. Nothing was sent.");

  const send = (tx: ReturnType<typeof api.tx.revive.call>) =>
    new Promise<{ events: { event: { section: string; method: string; data: { toString(): string }[] } }[] }>((resolve, reject) => {
      tx.signAndSend(payer, (r) => {
        if (r.dispatchError) {
          const m = r.dispatchError.isModule ? api.registry.findMetaError(r.dispatchError.asModule) : null;
          reject(new Error(m ? `${m.section}.${m.name}` : r.dispatchError.toString()));
        } else if (r.status.isInBlock) resolve(r as never);
      }).catch(reject);
    });

  // 1. Deploy.
  const dep = await send(api.tx.revive.instantiateWithCode(0, { refTime: (dry.gasRequired ?? dry.weightRequired).refTime, proofSize: (dry.gasRequired ?? dry.weightRequired).proofSize }, deposit + deposit / 10n, code, "0x", null) as never);
  const inst = dep.events.find((e) => e.event.section === "revive" && e.event.method === "Instantiated");
  if (!inst) throw new Error("Deployed, but no Instantiated event was found.");
  const contract = inst.event.data[1].toString();
  console.log(`Deployed. Contract ${contract}`);
  const afterDeploy = await show("After deploy");

  // 2. Close it (calls close(), which calls the System terminate).
  const { keccak256, toBytes } = await import("viem");
  const data = keccak256(toBytes("close()")).slice(0, 10);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cdry: any = await api.call.reviveApi.call(payer.address, contract, 0, null, null, data);
  const ok = cdry.result.isOk && !cdry.result.asOk.flags?.isRevert;
  console.log(`Close dry run: ${ok ? "ok" : "REVERTED or refused: " + cdry.result.toString().slice(0, 160)}`);
  if (!ok) throw new Error("The close call would not work, stopping here. The contract is still on the testnet.");
  const gas = cdry.gasRequired ?? cdry.weightRequired;
  await send(api.tx.revive.call(contract, 0, { refTime: gas.refTime, proofSize: gas.proofSize }, deposit, data) as never);
  const afterClose = await show("After close");

  // 3. Remove the code (only the uploader can).
  let afterRemove = afterClose;
  try {
    await send(api.tx.revive.removeCode(codeHash) as never);
    afterRemove = await show("After remove code");
  } catch (e) {
    console.log(`Remove code failed: ${e instanceof Error ? e.message : String(e)}`);
  }
  console.log(
    `Summary: deposit paid ${f(before.total - afterDeploy.total)} (incl. fee), back after close ${f(afterClose.total - afterDeploy.total)}, back after remove ${f(afterRemove.total - afterClose.total)}. Net cost ${f(before.total - afterRemove.total)} tPOT.`,
  );
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  })
  .then(() => process.exit(process.exitCode ?? 0));
