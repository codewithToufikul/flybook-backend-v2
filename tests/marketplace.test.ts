import { describe, expect, it } from "vitest";
import { canTransition, isValidCoinAmount, maxCoinsForOrder } from "../src/modules/marketplace/marketplace.logic";

describe("order coin rules", () => {
  it("1000 টাকার product-এ 30% = সর্বোচ্চ 300 coin", () => {
    expect(maxCoinsForOrder([{ pricePoisa: 100000, quantity: 1, coinUsagePercent: null }], 30, 100)).toBe(300);
  });
  it("coin 100-এর multiple হতে হবে", () => {
    expect(isValidCoinAmount(150, 300)).toBe(false);
    expect(isValidCoinAmount(200, 300)).toBe(true);
    expect(isValidCoinAmount(400, 300)).toBe(false);
  });
  it("status transition যাচাই", () => {
    expect(canTransition("PENDING", "PROCESSING")).toBe(true);
    expect(canTransition("DELIVERED", "PENDING")).toBe(false);
    expect(canTransition("SHIPPED", "CANCELLED")).toBe(false);
  });
});
