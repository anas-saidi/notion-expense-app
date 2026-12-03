import { createECDH, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, it, vi } from "vitest";
import type { Account, Category, Transaction } from "@/app/components/app-types";
import type { BillsData } from "@/lib/bills";
import { parsePushSubscription } from "./server";
import { CompanionStore } from "./store";
import { weeklySpending, weekDays } from "./finance";
import { billReminders } from "./reminders";

const owner = { id: "synthetic-member", email: null };
const stranger = { id: "other-member", email: null };

it("atomically binds and redeems once, requires the initiating household member, then revokes", async () => {
  const db = new PGlite();
  vi.stubEnv("ALLOWED_NOTION_USER_IDS", owner.id);
  try {
    await db.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
    await db.exec(readFileSync("supabase/migrations/20261203150000_pwa_companion.sql", "utf8"));
    const store = new CompanionStore(db, "synthetic-household");
    const foreign = new CompanionStore(db, "other-household");
    const link = await store.createLink(owner);
    expect(await store.approve(link.id, owner)).toBe(false);
    expect(await foreign.bind(link.id, link.proof)).toBeNull();
    const proof = (await store.bind(link.id, link.proof))!;
    expect(proof).not.toBe(link.proof);
    expect(await store.bind(link.id, link.proof)).toBeNull();
    expect(await store.redeem(link.id, proof)).toBeNull();
    expect(await store.approve(link.id, stranger)).toBe(false);
    expect(await store.approve(link.id, owner)).toBe(true);
    expect(await store.redeem(link.id, link.proof)).toBeNull();
    const grants = await Promise.all([store.redeem(link.id, proof), store.redeem(link.id, proof)]);
    const issued = grants.filter((token): token is string => !!token);
    expect(issued).toHaveLength(1);
    expect(await foreign.widgetOwner(issued[0])).toBeNull();
    expect(await store.widgetOwner(issued[0])).toEqual(owner);
    await store.revokeWidgets(stranger);
    expect(await store.widgetOwner(issued[0])).toEqual(owner);
    await store.revokeWidgets(owner);
    expect(await store.widgetOwner(issued[0])).toBeNull();
    const expired = await store.createLink(owner);
    await db.query("UPDATE finance_device_links SET expires_at=now() WHERE id=$1", [expired.id]);
    expect(await store.bind(expired.id, expired.proof)).toBeNull();

    const subscription = sampleSubscription();
    expect(await store.subscribe(owner, subscription)).toBe(true);
    expect(await store.subscribe(stranger, subscription)).toBe(false);
    const [device] = await store.devices();
    expect(await foreign.claim(device.endpoint_hash, owner.id, "rent:2026-12", "today")).toBe(false);
    expect(await Promise.all([
      store.claim(device.endpoint_hash, owner.id, "rent:2026-12", "today"),
      store.claim(device.endpoint_hash, owner.id, "rent:2026-12", "today"),
    ])).toEqual([true, false]);
    expect(await store.claim(device.endpoint_hash, owner.id, "rent:2026-12", "overdue")).toBe(true);
    await store.unsubscribe(owner, subscription.endpoint);
    expect(await store.claim(device.endpoint_hash, owner.id, "rent:2027-01", "today")).toBe(false);
    await db.exec("SET ROLE anon");
    await expect(db.query("SELECT * FROM finance_widget_grants")).rejects.toThrow(/permission denied/);
  } finally {
    vi.unstubAllEnvs();
    await db.close();
  }
});

function sampleSubscription(endpoint = "https://web.push.apple.com/sample") {
  const ecdh = createECDH("prime256v1");
  return { endpoint, keys: { p256dh: ecdh.generateKeys().toString("base64url"), auth: randomBytes(16).toString("base64url") } };
}
it("accepts a valid provider key and rejects arbitrary targets or malformed keys", () => {
  expect(parsePushSubscription(sampleSubscription())).toBeTruthy();
  for (const endpoint of ["http://web.push.apple.com/sample", "https://web.push.apple.com.example.org/sample",
    "https://127.0.0.1/sample", "https://web.push.apple.com:444/sample", "https://user@web.push.apple.com/sample",
    "https://fcm.googleapis.com/other-service"]) {
    expect(parsePushSubscription(sampleSubscription(endpoint))).toBeNull();
  }
  expect(parsePushSubscription({ ...sampleSubscription(), keys: { auth: "bad" } })).toBeNull();
});

it("alerts only on the scheduled day and next day, even at a month boundary", () => {
  const data: BillsData = { today: "2026-11-30", schedules: [
    { id: "rent", name: "Rent", categoryId: "housing", amount: 50, dueDate: "2026-11-30", repeat: "Monthly", metadata: { v: 1, partial: ["2026-11"] } },
  ], payments: [] };
  expect(billReminders(data, "2026-11-29")).toEqual([]);
  expect(billReminders(data, "2026-11-30")).toMatchObject([{ kind: "today", title: "Rent is due today" }]);
  expect(billReminders(data, "2026-12-01")).toMatchObject([{ kind: "overdue", title: "Rent is overdue" }]);
  expect(billReminders(data, "2026-12-02")).toEqual([]);
  data.payments = [{ id: "paid", date: "2026-11-30", billId: "rent", period: "2026-11", accountId: "joint", categoryId: "housing", amount: 25 }];
  expect(billReminders(data, "2026-12-01")).toHaveLength(1);
  data.payments[0].amount = 50;
  expect(billReminders(data, "2026-12-01")).toEqual([]);
  data.payments = [];
  data.schedules[0].metadata.skipped = ["2026-11"];
  expect(billReminders(data, "2026-11-30")).toEqual([]);
});

it("uses Monday-Sunday with signed daily flows and Finance’s Joint spending semantics", () => {
  const accounts = [{ id: "j", label: "Joined" }, { id: "p", label: "Hubby" }] as Account[];
  const categories = [{ id: "g", name: "Groceries", type: ["Household"], isTeamFund: true }] as Category[];
  const transactions = [
    { id: "prior", date: "2026-11-29", amount: 200, type: "Expense", category: "g", accountId: "j" },
    { id: "grocery", date: "2026-11-30", amount: 100, type: "Expense", category: "g", accountId: "p" },
    { id: "refund", date: "2026-12-02", amount: -10, type: "Expense", category: "g", accountId: "j" },
    { id: "transfer", date: "2026-12-02", amount: 100, type: "Transfer", fromAccountId: "p", toAccountId: "j" },
    { id: "future", date: "2026-12-06", amount: 30, type: "Expense", category: "g", accountId: "j" },
  ] as Transaction[];
  const { widget, breakdown } = weeklySpending(transactions, categories, accounts, "2026-12-03", "2026-12-03T08:00:00Z");
  expect(weekDays("2026-12-03")).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
  expect(widget.total).toBe(breakdown.total);
  expect(widget.total).toBe(90);
  expect(widget.bars.map(day => day.value)).toEqual([100, 0, -10, 0, 0, 0, 0]);
  expect(JSON.stringify(widget)).not.toMatch(/Groceries|refund|grocery/);
});
