import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { readContributionContext } from "@/lib/contribution-service";
import { notionLedgerConfigured } from "@/lib/notion-ledger";
import { databaseCoordinationConfigured } from "@/lib/financial-write-coordinator";
import { withMirrorMutation } from "@/lib/mirror/routes";
import { notionFetchJson, queryDatabaseAll } from "@/lib/notion-api";
import { billToday, deriveOccurrences, earmarkedByCategory, normalizedId } from "@/lib/bills";
import { readBills } from "@/lib/notion-bills";
import { cents, money } from "@/lib/contribution-agreements";
import { fullAllocationCut, verifyReviewedCut, type AllocationCutInput, type AllocationCutPreview } from "@/lib/joined-allocation-cut";
import { accountsAgreeWithCategories, getAssignBalanceByScope, getCategoryScope, monthBounds, scopeFromAccountLabel } from "@/app/components/app-utils";
import { calculateContributionStatus, contributionDue } from "@/app/components/contribution-utils";
import { isSavingsCategory } from "@/app/components/wallet-utils";

const FUNDS_DB = process.env.NOTION_FUNDS_DB ?? "1936a2be89228058990dc549172f1d45";
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const enabled = () => notionLedgerConfigured() && databaseCoordinationConfigured();
const validId = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const validMoney = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 1e9 && money(value) === value;
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const id = (value: string | undefined | null) => normalizedId(value ?? "");

async function readPreview(token: string, month: string) {
  const day = billToday();
  const bounds = monthBounds(month + "-01");
  const [context, funds, bills] = await Promise.all([
    readContributionContext(token, month),
    queryDatabaseAll(token, FUNDS_DB, { filter: { and: [
      { property: "Date", date: { on_or_after: bounds.start } },
      { property: "Date", date: { on_or_before: bounds.end } },
      { property: "Category", relation: { is_not_empty: true } },
    ] } }),
    readBills(token),
  ]);
  const { accounts, categories, transactions, agreements, ledger } = context;
  const agreement = agreements.find(a => a.month === month);
  if (!agreement || Object.values(agreement.planAdditions ?? {}).some(entry => entry.state === "funding") ||
      !accountsAgreeWithCategories(accounts, categories)) return null;
  const joinedAccounts = accounts.filter(a => !/saving/i.test(a.label) && scopeFromAccountLabel(a.label) === "joint");
  if (!joinedAccounts.length || joinedAccounts.some(account => {
    const jars = categories.filter(category => id(category.defaultAccount) === id(account.id));
    return account.balance == null || account.readyToAssign == null || jars.some(jar => jar.available == null) ||
      Math.abs(cents(account.balance - account.readyToAssign) - jars.reduce((total, jar) => total + cents(jar.available!), 0)) > 1;
  })) return null;
  const assigned = new Map<string, { categoryId: string; total: number; accountId: string | null; holderIds: Set<string>; revisions: string[] }>();
  for (const row of funds) {
    const p = row.properties;
    const categoryId = p.Category?.relation?.[0]?.id;
    if (!categoryId || !Number.isFinite(p.Planned?.number)) return null;
    const accountId = p["🏦 Accounts"]?.relation?.[0]?.id ?? null;
    const key = id(categoryId);
    const item = assigned.get(key) ?? { categoryId, total: 0, accountId, holderIds: new Set<string>(), revisions: [] as string[] };
    item.total = money(item.total + (p.Reverse?.checkbox ? -1 : 1) * p.Planned.number);
    item.holderIds.add(id(accountId));
    item.revisions.push(`${row.id}:${row.last_edited_time}:${p.Planned.number}:${Boolean(p.Reverse?.checkbox)}`);
    assigned.set(key, item);
  }
  const monthlySummary = {
    ...bounds, month, contributionAgreements: agreements, assignedByCategory: Array.from(assigned.values()),
    totalAssigned: 0, totalSpent: 0, spentByCategory: [],
  };
  const currentTx = transactions.filter(t => t.date >= bounds.start && t.date <= bounds.end);
  const status = calculateContributionStatus({ accounts, categories, transactions: currentTx, debtTransactions: transactions, monthlySummary });
  if (!status) return null;
  const reserve = money(ledger.outstanding.anas + ledger.outstanding.salma);
  const due = { anas: contributionDue(status, "anas"), salma: contributionDue(status, "salma") };
  const gap = money(reserve - getAssignBalanceByScope(accounts, due).joint);
  if (!validMoney(gap) || Math.round(gap) <= 0) return null;
  const earmarked = earmarkedByCategory(deriveOccurrences(bills.schedules, bills.payments, day, month), bounds.end);
  const preview: AllocationCutPreview = { month, gap, afterGap: 0, version: agreement.version, choices: [] };
  const holding = new Map<string, string>();
  for (const cat of categories) {
    const fund = assigned.get(id(cat.id));
    const account = accounts.find(a => id(a.id) === id(cat.defaultAccount));
    if (!account || account.readyToAssign == null || account.balance == null ||
        getCategoryScope(cat, accounts) !== "joint" || scopeFromAccountLabel(account.label) !== "joint" || /saving/i.test(account.label) ||
        cat.archived || cat.snoozed || isSavingsCategory(cat) || cat.type[0]?.trim().toLowerCase() !== "wants" ||
        (earmarked[id(cat.id)] ?? 0) > 0 || !fund || fund.holderIds.size !== 1 || !fund.holderIds.has(id(account.id))) continue;
    const afterAvailable = fullAllocationCut(gap, cat.available, fund.total);
    if (afterAvailable == null || cat.available == null) continue;
    // A reverse fund changes the category and its holder, never the cash or the agreement.
    const afterAccounts = accounts.map(a => a.id === account.id ? { ...a, readyToAssign: money(account.readyToAssign! + gap) } : a);
    if (cents(getAssignBalanceByScope(afterAccounts, due).joint - reserve) !== 0) continue;
    preview.choices.push({ categoryId: cat.id, name: cat.name, available: money(cat.available), afterAvailable, revision: digest(fund.revisions.sort()) });
    holding.set(cat.id, account.id);
  }
  preview.choices.sort((a,b) => b.available - a.available || a.name.localeCompare(b.name));
  return { preview, holding };
}

export async function GET(req: NextRequest) {
  const token = process.env.NOTION_TOKEN;
  const month = req.nextUrl.searchParams.get("month");
  if (!token || !enabled() || month !== billToday().slice(0, 7)) return reply({ preview: null });
  try { return reply({ preview: (await readPreview(token, month))?.preview ?? null }); }
  catch { return reply({ error: "Couldn’t verify a cut right now." }, 503); }
}

export const POST = withMirrorMutation(async (req: NextRequest) => {
  const token = process.env.NOTION_TOKEN;
  if (!token || !enabled()) return reply({ error: "Allocation changes are unavailable. Nothing changed." }, 503);
  const input: AllocationCutInput | null = await req.json().catch(() => null);
  if (!input || input.month !== billToday().slice(0, 7) || !validId(input.categoryId) ||
      !validId(input.version) || typeof input.revision !== "string" || !/^[a-f0-9]{64}$/.test(input.revision) || !validMoney(input.gap) || !validMoney(input.expectedAvailable)) {
    return reply({ error: "Refresh the funding amounts and review the cut again." }, 400);
  }
  // A reviewed snapshot gets one stable write identity, even across a page reload.
  const title = `Joined gap cut ${digest([input.month, input.version, id(input.categoryId), input.gap, input.expectedAvailable, input.revision])}`;
  const existing = () => queryDatabaseAll(token, FUNDS_DB, { filter: { property: "Name", title: { equals: title } } });
  function matches(rows: any[]) {
    const p = rows[0]?.properties;
    return rows.length === 1 && p.Reverse?.checkbox && p.Planned?.number === input!.gap &&
      p.Date?.date?.start?.slice(0, 7) === input!.month && id(p.Category?.relation?.[0]?.id) === id(input!.categoryId);
  }
  try {
    const rows = await existing();
    if (rows.length) return matches(rows) ? reply({ saved: true }) : reply({ error: "This cut needs review before continuing." }, 409);
    const fresh = await readPreview(token, input.month);
    const choice = verifyReviewedCut(fresh?.preview ?? null, input);
    const holder = choice && fresh?.holding.get(choice.categoryId);
    if (!holder) return reply({ error: "The balance or available allocation changed. Refresh and review the cut again." }, 409);
    try {
      await notionFetchJson(token, "/pages", { method: "POST", retries: 0, body: {
        parent: { database_id: FUNDS_DB },
        properties: {
          Name: { title: [{ text: { content: title } }] }, Date: { date: { start: input.month + "-01" } },
          Category: { relation: [{ id: input.categoryId }] }, "🏦 Accounts": { relation: [{ id: holder }] },
          Planned: { number: input.gap }, "Assignment Type": { select: { name: "Additional" } }, Reverse: { checkbox: true },
        },
      } });
    } catch {
      if (await existing().then(matches, () => false)) return reply({ saved: true });
      return reply({ error: "Couldn’t confirm the cut. Refresh the budget before trying again." }, 503);
    }
    return reply({ saved: true });
  } catch {
    return reply({ error: "Couldn’t verify the budget. Refresh before trying again." }, 503);
  }
});

export const maxDuration = 240;
