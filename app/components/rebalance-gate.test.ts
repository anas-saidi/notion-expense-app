import { describe, expect, it } from "vitest";
import { rebalanceGate } from "./RebalancePending";
describe("Rebalance first-tap gate", () => {
  it("keeps the intent open while balances are loading", () => {
    expect(rebalanceGate({ loading:true, monthMatches:false, error:false })).toBe("loading");
  });
  it("never opens the editor for a failed or different month snapshot", () => {
    expect(rebalanceGate({ loading:false, monthMatches:true, error:true })).toBe("retry");
    expect(rebalanceGate({ loading:false, monthMatches:false, error:false })).toBe("retry");
  });
  it("opens the editor when the selected month is verified", () => {
    expect(rebalanceGate({ loading:false, monthMatches:true, error:false })).toBe("ready");
  });
});
