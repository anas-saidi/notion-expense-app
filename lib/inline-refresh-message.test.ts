import { describe, expect, it } from "vitest";
import { inlineRefreshMessage } from "./inline-refresh-message";

describe("Finance inline refresh status", () => {
  const idle = { pending: false, slow: false, failed: false, hasFigures: false };
  it("stays quiet for an idle or quick pending read", () => {
    expect(inlineRefreshMessage(idle)).toBe("");
    expect(inlineRefreshMessage({ ...idle, pending: true, hasFigures: true })).toBe("");
  });
  it("a slow pending read does not claim failure or stale data", () => {
    expect(inlineRefreshMessage({ ...idle, pending: true, slow: true, failed: true, hasFigures: true })).toBe("Updating…");
  });
  it("distinguishes retained figures from a failure without figures", () => {
    expect(inlineRefreshMessage({ ...idle, failed: true, hasFigures: true })).toBe("Showing last saved figures");
    expect(inlineRefreshMessage({ ...idle, failed: true })).toBe("Couldn’t refresh");
  });
});
