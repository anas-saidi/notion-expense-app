import { NextRequest } from "next/server";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { billToday } from "@/lib/bills";
import type { AllocationCutPreview } from "@/lib/joined-allocation-cut";

const stub = vi.hoisted(() => ({ read: vi.fn(), bills: vi.fn(), query: vi.fn(), write: vi.fn() }));
vi.mock("@/lib/contribution-service", () => ({ readContributionContext: stub.read }));
vi.mock("@/lib/notion-bills", () => ({ readBills: stub.bills }));
vi.mock("@/lib/notion-api", () => ({ notionFetchJson: stub.write, queryDatabaseAll: stub.query }));
vi.mock("@/lib/financial-write-coordinator", () => ({ databaseCoordinationConfigured: () => true }));
vi.mock("@/lib/notion-ledger", () => ({ notionLedgerConfigured: () => true }));
vi.mock("@/lib/mirror/routes", () => ({ withMirrorMutation: (handler: unknown) => handler }));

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
