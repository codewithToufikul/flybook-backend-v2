import { describe, expect, it } from "vitest";
import { browsingCoins } from "../src/modules/wallet/wallet.logic";

describe("browsing reward", () => {
  it("10 মিনিটে 16 coin (1.6/min)", () => {
    expect(browsingCoins(10 * 60000, 160, 0, 500)).toBe(16);
  });
  it("দৈনিক cap পেরোয় না", () => {
    expect(browsingCoins(1000 * 60000, 160, 490, 500)).toBe(10);
  });
  it("এক মিনিটের কমে 0", () => {
    expect(browsingCoins(30000, 160, 0, 500)).toBe(0);
  });
});
