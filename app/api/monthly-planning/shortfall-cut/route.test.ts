import { NextRequest } from "next/server";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { billToday } from "@/lib/bills";
import type { AllocationCutPreview } from "@/lib/joined-allocation-cut";

const stub = vi.hoisted(() => ({ read: vi.fn(), bills: vi.fn(), query: vi.fn(), write: vi.fn(), once: vi.fn() }));
vi.mock("@/lib/contribution-service", () => ({ readContributionContext: stub.read }));
vi.mock("@/lib/notion-bills", () => ({ readBills: stub.bills }));
vi.mock("@/lib/notion-api", () => ({ notionFetchJson: stub.write, queryDatabaseAll: stub.query }));
vi.mock("@/lib/financial-write-coordinator", () => ({ databaseCoordinationConfigured: () => true }));
vi.mock("@/lib/notion-ledger", () => ({ notionLedgerConfigured: () => true }));
vi.mock("@/lib/mirror/routes", () => ({ withMirrorMutation: (handler: unknown) => handler }));

vi.mock("@/lib/mcp/operations", () => ({ mcpOperations: () => ({ once: stub.once }) }));

import { GET, POST } from "./route";

const today = billToday();
const month = today.slice(0, 7);
const version = "aaaaaaaa-1111-4111-8111-000000000000";
const holder = "aaaaaaaa-1111-4111-8111-111111111111";
const jar = "aaaaaaaa-1111-4111-8111-222222222222";
const rent = "aaaaaaaa-1111-4111-8111-333333333333";
const targets = { anas: 650, salma: 350 };
const cats = [
  { id: jar, name: "Dining out", available: 160, type: ["Wants"] },
  { id: rent, name: "Rent", available: 1929, type: ["Obligations"] },
].map(c => ({ ...c, icon: null, owner: null, defaultAccount: holder, planned: c.available, lastMonthSpent: null, isTeamFund: true }));
const get = () => GET(new NextRequest(`http://localhost/api/monthly-planning/shortfall-cut?month=${month}`));
const post = (body: object) => POST(new NextRequest("http://localhost/api/monthly-planning/shortfall-cut", { method: "POST",
  body: JSON.stringify(body), headers: {"Content-Type":"application/json"} }));
let saved: Array<{ id: string; properties: Record<string, any> }>;
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NOTION_TOKEN", "mock-notion");
  saved = [];
  stub.read.mockResolvedValue({
    accounts: [
      { id: holder, label: "Joined", balance: 1000, readyToAssign: -1089, type: "Checking" },
      { id: "anas", label: "Hubby Checking", contributionPercent: .65, balance: 1000, readyToAssign: 1000 },
      { id: "salma", label: "Wife Checking", contributionPercent: .35, balance: 1000, readyToAssign: 1000 },
    ],
    categories: cats, transactions: [], agreements: [{ month, version, targets, original: targets, shares:{anas:.65,salma:.35}, confirmedAt:"", updatedAt:"" }],
    ledger: { outstanding: { anas: 0, salma: 0 } },
  });
  stub.bills.mockResolvedValue({ schedules: [], payments: [], today });
  stub.query.mockImplementation(async (_token, _db, opts) => opts.filter.property === "Name"
    ? saved.filter(row => row.properties.Name.title[0].text.content === opts.filter.title.equals)
    : cats.map(c => ({ id:c.id, last_edited_time:today, properties: { Category:{relation:[{id:c.id}]}, "🏦 Accounts":{relation:[{id:holder}]}, Planned:{number:c.planned} } })));
  stub.write.mockImplementation(async (_token, resource, options) => {
    expect(resource).toBe("/pages");
    expect(options.retries).toBe(0);
    const row = { id: "new-fund", properties: options.body.properties };
    saved.push(row);
    return { data: row };
  });
});
afterEach(() => vi.unstubAllEnvs());

async function readChoice() {
  const result = await get();
  const { preview }: { preview: AllocationCutPreview } = await result.json();
  expect(result.status).toBe(200);
  expect(preview).toMatchObject({ gap: 89, afterGap: 0, version, choices: [{ categoryId: jar, available: 160, afterAvailable: 71 }] });
  expect(preview.choices).toHaveLength(1);
  return { month, version, gap: preview.gap, categoryId: jar, expectedAvailable: 160, revision: preview.choices[0].revision };
}
describe("Joined allocation cut endpoint", () => {
  it("previews only the optional jar, then records one reverse fund even if replayed", async () => {
    const input = await readChoice();
    expect(stub.write).not.toHaveBeenCalled();
    expect((await post(input)).status).toBe(200);
    expect((await post(input)).status).toBe(200);
    expect(stub.write).toHaveBeenCalledTimes(1);
    expect(saved[0].properties).toMatchObject({ Reverse: { checkbox: true }, Planned: { number: 89 }, Category: { relation: [{ id: jar }] } });
    expect(targets).toEqual({ anas: 650, salma: 350 });
  });
  it("matches the app's 62.87 MAD gap even with archived jars and fractional rollup residuals", async () => {
    const baseline = await stub.read();
    stub.read.mockResolvedValue({
      ...baseline,
      accounts: baseline.accounts.map((a: { id: string }) => a.id === holder ? {
        ...a, readyToAssign: -1062.87,
      } : a),
      categories: [
        { ...cats[0], type: ["Household", "Wants"] },
        { ...cats[1], available: 1902.55 },
        { ...cats[1], id: "archived", available: 34, archived: true },
      ],
    });
    const { preview } = await (await get()).json();
    expect(preview).toMatchObject({ gap: 62.87, afterGap: 0, choices: [{ categoryId: jar, available: 160, afterAvailable: 97.13 }] });
    const input = { month, version, gap: preview.gap, categoryId: jar, expectedAvailable: 160, revision: preview.choices[0].revision };
    expect((await post(input)).status).toBe(200);
    expect(saved[0].properties.Planned.number).toBe(62.87);
    expect(targets).toEqual({ anas: 650, salma: 350 });
  });
  it("distinguishes a fresh budget with no eligible jar from out-of-sync balances", async () => {
    const baseline = await stub.read();
    stub.read.mockResolvedValue({ ...baseline, categories: cats.map(c => ({ ...c, type: ["Obligations"] })) });
    expect((await (await get()).json()).preview.choices).toEqual([]);
    stub.read.mockResolvedValue({ ...baseline, categories: cats.map(c => ({ ...c, available: 0 })) });
    expect(await (await get()).json()).toEqual({ preview: null, reason: "refresh" });
    expect(stub.write).not.toHaveBeenCalled();
  });
  it("doesn't offer a cut before the contribution agreement exists", async () => {
    const baseline = await stub.read();
    stub.read.mockResolvedValue({ ...baseline, agreements: [] });
    expect(await (await get()).json()).toEqual({ preview: null, reason: "no-agreement" });
  });
  it("rejects a stale preview before writing", async () => {
    const input = await readChoice();
    expect((await post({ ...input, expectedAvailable: 161 })).status).toBe(409);
    expect((await post({ ...input, gap: 88 })).status).toBe(409);
    expect(stub.write).not.toHaveBeenCalled();
  });
  it("withdraws an option when the jar is needed for a bill", async () => {
    const input = await readChoice();
    stub.bills.mockResolvedValue({ payments: [], today, schedules: [
      { id: "bill", name: "Existing bill", amount: 10, categoryId: jar, dueDate: today, repeat: "None", metadata: { v: 1 } },
    ] });
    expect((await get()).status).toBe(200);
    expect((await post(input)).status).toBe(409);
    expect(stub.write).not.toHaveBeenCalled();
  });
  it("recovers a recorded cut if the first write response is lost", async () => {
    const input = await readChoice();
    stub.write.mockImplementationOnce(async (_token, _path, options) => {
      saved.push({ id:"already-recorded", properties:options.body.properties });
      throw new Error("Response lost");
    });
    expect((await post(input)).status).toBe(200);
    expect(stub.write).toHaveBeenCalledTimes(1);
  });
});

describe("combined Joined allocation cuts", () => {
  const secondJar = "aaaaaaaa-1111-4111-8111-444444444444";
  beforeEach(async () => {
    const base = await stub.read();
    const sample = [{ ...cats[0], available: 40, planned: 40 },
      { ...cats[0], id: secondJar, name: "Fun", available: 30, planned: 30 },
      { ...cats[1], available: 1992.87, planned: 1992.87 }];
    stub.read.mockResolvedValue({ ...base, categories: sample,
      accounts: base.accounts.map((a: { id: string }) => a.id === holder ? { ...a, readyToAssign: -1062.87 } : a) });
    stub.query.mockImplementation(async () => sample.map(c => ({ id: c.id, last_edited_time: today, properties: {
      Category: {relation:[{id:c.id}]}, "🏦 Accounts": {relation:[{id:holder}]}, Planned: {number:c.planned},
    }})));
    const claims = new Map<string, object | null>();
    stub.once.mockImplementation(async (_scope, key, _tool, _input, run) => {
      if (claims.has(key)) {
        const prior = claims.get(key);
        if (!prior) throw new Error("Operation is pending");
        return prior;
      }
      claims.set(key, null);
      const result = await run();
      claims.set(key, result);
      return result;
    });
  });

  async function readCombined() {
    const { preview }: { preview: AllocationCutPreview } = await (await get()).json();
    expect(preview).toMatchObject({ gap: 62.87, afterGap: 0, choices: [], combined: [
      { categoryId: jar, amount: 40, available: 40, afterAvailable: 0 },
      { categoryId: secondJar, amount: 22.87, available: 30, afterAvailable: 7.13 },
    ]});
    return { month, version, gap: preview.gap, cuts: preview.combined!.map(({ categoryId, amount, available, revision }) =>
      ({ categoryId, amount, available, revision })) };
  }

  it("closes the exact gap, protects the rent jar, and cannot apply the same cuts twice", async () => {
    const input = await readCombined();
    expect(stub.write).not.toHaveBeenCalled();
    expect((await post(input)).status).toBe(200);
    expect((await post(input)).status).toBe(200);
    expect(saved.map(row => [row.properties.Category.relation[0].id, row.properties.Planned.number, row.properties.Reverse.checkbox]))
      .toEqual([[jar, 40, true], [secondJar, 22.87, true]]);
    expect(targets).toEqual({ anas: 650, salma: 350 });
  });
  it("rejects duplicate jars and stale versions before changing any funds", async () => {
    const input = await readCombined();
    expect((await post({ ...input, cuts: [input.cuts[0], { ...input.cuts[1], categoryId: jar }] })).status).toBe(400);
    expect((await post({ ...input, version: secondJar })).status).toBe(409);
    expect(stub.write).not.toHaveBeenCalled();
  });
  it("excludes a jar earmarked for an unpaid bill even when it prevents covering the gap", async () => {
    const input = await readCombined();
    stub.bills.mockResolvedValue({ payments: [], today, schedules: [
      { id: "bill", name: "Existing bill", amount: 10, categoryId: secondJar, dueDate: today, repeat: "None", metadata: { v: 1 } },
    ] });
    expect((await (await get()).json()).preview.combined).toBeUndefined();
    expect((await post(input)).status).toBe(409);
    expect(stub.write).not.toHaveBeenCalled();
  });
  it("never silently retries a partially confirmed operation or claims the gap was closed", async () => {
    const input = await readCombined();
    const write = stub.write.getMockImplementation()!;
    stub.write.mockImplementationOnce(write).mockRejectedValueOnce(new Error("Unknown Notion outcome"));
    const response = await post(input);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Couldn’t confirm all cuts. Check Budget activity before trying again." });
    expect((await post(input)).status).toBe(503);
    expect(stub.write).toHaveBeenCalledTimes(2);
    expect(saved).toHaveLength(1);
    expect(targets).toEqual({ anas: 650, salma: 350 });
  });
});
