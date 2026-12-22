import { chainFacts } from "@/lib/chainFacts";
import { createPublicClient, http } from "viem";
import { PORTALDOT_CONSOLE, PORTALDOT_MAINNET } from "@/lib/types";
import { confirmSteps, stakeSteps } from "@/lib/stakeProof";
import { STAKE_COPY } from "@/lib/stakeCopy";
import { PROOF, STAKE_CONTRACT, type ProofRow } from "@/lib/chainProof";

export const dynamic = "force-dynamic";
export const metadata = { title: "On the chain", description: "What Portalsweeper does on Portaldot, read live from the chain." };

// The recorded runs happened on the testnet, so their links and receipts always come from there, whichever chain the site is on.
const TEST_CONSOLE = `https://node-console.portaldot.dev/?rpc=${encodeURIComponent("wss://test-node-v3.portaldot.dev")}`;
const testBlock = (block: number | string) => `${TEST_CONSOLE}#/explorer/query/${block}`;
const testClient = () => createPublicClient({ transport: http("https://test-evm-rpc-v3.portaldot.dev", { timeout: 6_000, retryCount: 0 }) });

// The five strongest proofs stay on show; the rest fold away.
const TOP_HASHES = [
  "0xebf6729cfea048e05fd6f8a467c44a309d72aa84bd052efdf9237a93ebbef94f", // one action: mint, traits, SHARD, note
  "0xf3460a822018aa88a1d5a746b4e5e81a3b6f777c0207d26766d966198b4ecbc7", // redeem 100 SHARD for a Portal
  "0xdb68140095b7bae93e7894e6f00426a91fff0685a5129f41decb04b939a5eec1", // stake won, contract paid
  "0xed5b9b7700fa50a6b803b00286888e39578cec7272b84b01fa2df378b802c34b", // Portal stake payout
  "0x66e0f1b146f6c280a470c64166887a4dbdcec95870e97883f58a5792b57ab4aa", // backing pool payout
];

function ProofTable({ rows }: { rows: ProofRow[] }) {
  return (
    <div className="mkp-scroll">
      <table className="mkp-table">
        <thead><tr><th>What happened</th><th>Block</th><th>Hash</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.hash}>
              <td>{r.what}</td>
              <td>{r.block}</td>
              <td><a className="whitespace-nowrap font-mono text-[13px]" href={testBlock(r.block ?? r.hash)} target="_blank" rel="noreferrer">{r.hash.slice(0, 8)}…{r.hash.slice(-4)}</a></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function ChainPage() {
  const { facts, head } = await chainFacts();
  const top = PROOF.filter((r) => TOP_HASHES.includes(r.hash));
  const rest = PROOF.filter((r) => !TOP_HASHES.includes(r.hash));
  const steps = stakeSteps();
  const confirmed = await confirmSteps(steps, testClient());
  return (
    <main className="mkp">
      <div className="mkp-in mkp-m">
        <h1 className="mkp-h1">What runs on Portaldot</h1>
        <p className="mkp-lead">
          {PORTALDOT_MAINNET ? "This site is on Portaldot mainnet. " : "This site is on the Portaldot V3 testnet. "}The list below is read from the chain the moment you open this page{head ? `, at block ${head.toLocaleString("en-US")}` : ""}.
        </p>
        {!PORTALDOT_MAINNET && (
          <p className="mkp-p mt-3">
            A Portaldot account can pay its chain fee in SHARD. The chain swaps a little SHARD for tPOT through the SHARD pool, and the account never needs tPOT. The last transaction in the table below shows it.
          </p>
        )}

        {[["live", "Live now"], ["waiting", "Built, not switched on yet"]].map(([state, title]) => {
          const list = facts.filter((f) => f.state === state);
          return list.length > 0 && (
            <section key={state} className="mkp-sec">
              <h2 className="mkp-h2">{title}</h2>
              <ul className="mkp-list">
                {list.map((f) => (
                  <li key={f.key}>
                    <div className="py-2">
                      <b>{f.label}</b>
                      <p className="mkp-p mt-1 break-words">{f.value}</p>
                      <p className="mkp-sm mt-1">Check it: {f.how}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}

        <section className="mkp-sec">
          <h2 className="mkp-h2">Earlier practice runs</h2>
          <p className="mkp-p mt-2">
            {PORTALDOT_MAINNET ? "Before mainnet, the game ran on Portaldot's testnet with test coins that have no value. It had a SHARD token, tPOT stakes and backing pools then. None of those are switched on today. " : "These ran on the Portaldot V3 testnet with test coins that have no value. "}Every row is a real testnet transaction, and each link opens its block in the chain explorer.
          </p>
          <ProofTable rows={top} />
          <details className="mkp-more !mt-0 !border-t-0">
            <summary>The other {rest.length} transactions</summary>
            <div><ProofTable rows={rest} /></div>
          </details>
          <details className="mkp-more">
            <summary>A staked match, step by step</summary>
            <div>
              <p className="mkp-p">{STAKE_COPY.intro}</p>
              <div className="mkp-scroll">
                <table className="mkp-table">
                  <thead><tr><th>Step</th><th>Match</th><th>Block</th><th>Receipt now</th></tr></thead>
                  <tbody>
                    {steps.map((s, i) => (
                      <tr key={s.hash}>
                        <td>{STAKE_COPY.steps[s.kind]}</td>
                        <td>{s.match === "setup" ? "Setup" : s.match === "win" ? "Win" : "Draw"}</td>
                        <td><a href={testBlock(s.block)} target="_blank" rel="noreferrer">{s.block}</a></td>
                        <td>{confirmed[i] ? "Success" : "Not read just now"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mkp-sm mt-3">The escrow wallet was ours, and the game moved the coins. So this run shows the flow works on the chain, not that it is trustless. This page reads each receipt again from the testnet every time you open it.</p>
              <p className="mkp-sm mt-3">Later runs used a stake contract at <span className="break-all font-mono text-white">{STAKE_CONTRACT}</span>, also on the testnet. A wallet needed about 9 tPOT free to open a staked match and 5 to join one, because the chain keeps a storage fee.</p>
            </div>
          </details>
        </section>

        <p className="mt-10"><a className="mkp-link" href={PORTALDOT_CONSOLE} target="_blank" rel="noreferrer">Open the {PORTALDOT_MAINNET ? "mainnet" : "testnet"} explorer</a></p>
      </div>
    </main>
  );
}
