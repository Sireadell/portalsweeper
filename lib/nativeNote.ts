// A daily note posted with Portaldot's built-in system.remarkWithEvent, so no contract and no 0x wallet are needed.
// The note text is the day's fingerprint. It is kept in the block, so anyone can read it back from the block hash
// and the position of the call inside that block.
import type { ApiPromise } from "@polkadot/api";
import type { KeyringPair } from "@polkadot/keyring/types";

export type NativeNote = { blockHash: string; blockNumber: number; index: number; txHash: string; sender: string };

const SEND_TIMEOUT_MS = 45_000;

export async function postNativeNote(api: ApiPromise, pair: KeyringPair, text: string): Promise<NativeNote> {
  const tx = api.tx.system.remarkWithEvent(text);
  return new Promise<NativeNote>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The note was sent but did not land in time.")), SEND_TIMEOUT_MS);
    tx.signAndSend(pair, async ({ status, dispatchError, txIndex, txHash }) => {
      if (dispatchError) {
        clearTimeout(timer);
        const m = dispatchError.isModule ? api.registry.findMetaError(dispatchError.asModule) : null;
        return reject(new Error(m ? `${m.section}.${m.name}` : dispatchError.toString()));
      }
      if (!status.isInBlock) return;
      clearTimeout(timer);
      try {
        const blockHash = status.asInBlock.toHex();
        const header = await api.rpc.chain.getHeader(blockHash);
        resolve({ blockHash, blockNumber: header.number.toNumber(), index: txIndex ?? -1, txHash: txHash.toHex(), sender: pair.address });
      } catch (e) {
        reject(e);
      }
    }).catch((e) => {
      clearTimeout(timer);
      reject(e);
    });
  });
}

// Reads the note back from the chain. Returns the text and who sent it, or null when that spot holds no remark.
export async function readNativeNote(api: ApiPromise, blockHash: string, index: number): Promise<{ text: string; sender: string } | null> {
  const block = await api.rpc.chain.getBlock(blockHash);
  const ext = block.block.extrinsics[index];
  if (!ext) return null;
  const { section, method } = ext.method;
  if (section !== "system" || (method !== "remarkWithEvent" && method !== "remark")) return null;
  // The fingerprint is a 0x hex string, so the chain keeps it as 32 raw bytes. Hand it back as the same 0x hex text.
  return { text: ext.method.args[0].toHex(), sender: ext.signer.toString() };
}
