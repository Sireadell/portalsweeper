import { beforeAll, describe, expect, it } from "vitest";
import { Keyring } from "@polkadot/keyring";
import { u8aToHex, u8aWrapBytes } from "@polkadot/util";
import { cryptoWaitReady, decodeAddress } from "@polkadot/util-crypto";
import { generateBoard } from "./engine";
import { mappedAccount, recipientAccount } from "./native";
import { isWallet, potSignature, recoverWallet, shortWallet } from "./walletId";

describe("Portaldot Wallet players", () => {
  let address = "";
  let key = "";
  let sign: (text: string) => string;

  beforeAll(async () => {
    await cryptoWaitReady();
    const pair = new Keyring({ type: "sr25519", ss58Format: 42 }).addFromUri("//portalsweeper-test");
    address = pair.address;
    key = u8aToHex(pair.publicKey);
    // Browser wallets wrap the text in <Bytes> before signing it.
    sign = (text) => u8aToHex(pair.sign(u8aWrapBytes(text)));
  });

  it("reads who signed", async () => {
    expect(await recoverWallet("hello", potSignature(key, sign("hello")))).toBe(key);
  });

  it("refuses another message, or a signature passed off as someone else's", async () => {
    await expect(recoverWallet("other", potSignature(key, sign("hello")))).rejects.toThrow();
    await expect(recoverWallet("hello", potSignature("0x" + "11".repeat(32), sign("hello")))).rejects.toThrow();
  });

  it("is the account that receives Portals", () => {
    expect(isWallet(key)).toBe(true);
    expect(mappedAccount(key)).toBe(address);
    expect(recipientAccount(address)).toBe(address);
    expect(u8aToHex(decodeAddress(mappedAccount(key)))).toBe(key);
    expect(shortWallet(key)).toBe(`${address.slice(0, 6)}…${address.slice(-4)}`);
  });

  it("gets its own ranked board", () => {
    const meta = { id: 1, name: "Portal #1", image: "", traits: [] } as unknown as Parameters<typeof generateBoard>[0];
    const mine = generateBoard(meta, "2026-12-17", "salt", undefined, key);
    expect(mine).not.toEqual(generateBoard(meta, "2026-12-17", "salt"));
    expect(mine).toEqual(generateBoard(meta, "2026-12-17", "salt", undefined, key));
  });
});
