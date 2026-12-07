import { beforeEach, expect, it } from "vitest";
import { readHomeOverview, saveHomeOverview } from "./saved-home-overview";

const items = new Map<string, string>();
const storage = { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => { items.set(k, v); } };
const a = { due: 78, repayment: 0, confirmed: true, progress: 0.3 };
const overview = { jointPlan: 300, partners: { anas: a, salma: a } };
const date = 123456;
beforeEach(() => items.clear());
it("returns the same account's recent month, never another user or month", () => {
  saveHomeOverview(storage, "owner-a", "2026-12", overview, date);
  expect(readHomeOverview(storage, "owner-a", "2026-12", date + 1)).toEqual(overview);
  expect(readHomeOverview(storage, "owner-b", "2026-12", date + 1)).toBeNull();
  expect(readHomeOverview(storage, "owner-a", "2027-01", date + 1)).toBeNull();
});
it("does not use an old, future, corrupted, or invalid overview", () => {
  saveHomeOverview(storage, "owner-a", "2026-12", overview, date);
  expect(readHomeOverview(storage, "owner-a", "2026-12", date + 86400000)).toBeNull();
  expect(readHomeOverview(storage, "owner-a", "2026-12", date - 1)).toBeNull();
  const key = [...items.keys()][0];
  items.set(key, "broken JSON");
  expect(readHomeOverview(storage, "owner-a", "2026-12", date)).toBeNull();
  saveHomeOverview(storage, "owner-a", "2026-12", { ...overview, jointPlan: NaN }, date);
  expect(readHomeOverview(storage, "owner-a", "2026-12", date)).toBeNull();
});
