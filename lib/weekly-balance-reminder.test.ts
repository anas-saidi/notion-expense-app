import { describe, expect, it } from "vitest";
import { parseSubscription, pushEndpoint, saturdaySlot } from "./weekly-balance-reminder";
describe("weekly balance reminder", () => {
  it("uses Saturday 10:00–10:59 GMT only", () => {
    expect(saturdaySlot(new Date("2026-12-19T10:00:00Z"))).toBe("2026-12-19");
    expect(saturdaySlot(new Date("2026-12-19T10:59:59Z"))).toBe("2026-12-19");
    for(const t of ["2026-12-19T09:59:59Z","2026-12-19T11:00:00Z","2026-12-18T10:00:00Z","2026-12-20T10:00:00Z"])
      expect(saturdaySlot(new Date(t))).toBeNull();
  });
  it("accepts explicit providers only and rejects credentials, ports and lookalikes", () => {
    expect(pushEndpoint("https://web.push.apple.com/Qabcdef")).toBe("https://web.push.apple.com/Qabcdef");
    for(const url of ["https://web.push.apple.com.evil.test/a","http://web.push.apple.com/a","https://user@web.push.apple.com/a",
      "https://web.push.apple.com:8081/a","https://web.push.apple.com/#a", "https://localhost/a", "https://127.0.0.1/a"])
      expect(pushEndpoint(url)).toBeNull();
  });
  it("rejects malformed keys", () => {
    const sample = { endpoint:"https://web.push.apple.com/test",keys:{ auth: Buffer.alloc(16,1).toString("base64url"), p256dh:Buffer.concat([Buffer.from([4]),Buffer.alloc(64,1)]).toString("base64url") } };
    expect(parseSubscription(sample)).toEqual(sample);
    expect(parseSubscription({...sample,keys:{...sample.keys,auth:"invalid"}})).toBeNull();
  });
});
