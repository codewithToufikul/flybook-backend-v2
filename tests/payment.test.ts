import { describe, expect, it } from "vitest";
import { epsAmountPoisa, isEpsSuccess } from "../src/modules/payment/payment.logic";

describe("EPS verification", () => {
  it("শুধু Success/Completed-ই সফল", () => {
    expect(isEpsSuccess({ Status: "Success" })).toBe(true);
    expect(isEpsSuccess({ status: "Completed" })).toBe(true);
    expect(isEpsSuccess({ Status: "Failed" })).toBe(false);
    expect(isEpsSuccess(null)).toBe(false);
    expect(isEpsSuccess({})).toBe(false);
  });
  it("amount poisa-তে মেলে", () => {
    expect(epsAmountPoisa({ TotalAmount: 880 })).toBe(88000);
    expect(epsAmountPoisa({})).toBeNull();
  });
});
