import { describe, expect, it } from "vitest";
import { mappedAccount, walletOf } from "./native";
import { formatPot, potAddress } from "./pot";

const EVM = "0x9cebE7C313b0c86c55D956A3d07bD191fdDABF9A";
const KEY = "0xd43593c715fdd31c61141abd04a99fd6822c8558854ccde39a5684e7a56da27d";

describe("where a player receives POT", () => {
  it("gives a Portaldot Wallet its own address", () => {
    expect(potAddress(KEY)).toBe("5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY");
  });
  it("gives an 0x wallet the account it controls, the same one Portals go to", () => {
    expect(potAddress(EVM)).toBe(mappedAccount(EVM));
    expect(walletOf(potAddress(EVM))).toBe(EVM.toLowerCase());
  });
  it("refuses anything that is not a wallet", () => {
    for (const bad of ["", "0x12", "5Grwva", `${EVM}00`]) expect(() => potAddress(bad)).toThrow();
  });
});

describe("showing an amount of POT", () => {
  it("rounds down to 4 decimals", () => {
    expect(formatPot(0n, 12)).toBe("0");
    expect(formatPot(5_000000000000n, 12)).toBe("5");
    expect(formatPot(53_349999999999n, 12)).toBe("53.3499");
    expect(formatPot(1234567_500000000000n, 12)).toBe("1,234,567.5");
    expect(formatPot(1n, 12)).toBe("less than 0.0001");
  });
});
