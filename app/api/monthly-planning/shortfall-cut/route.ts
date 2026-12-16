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
import { fullAllocationCut, MAX_COMBINED_CUTS, suggestCombinedCut, verifyCombinedCut, verifyReviewedCut, type AllocationCutInput, type AllocationCutPreview, type CombinedCutInput, type CombinedCutLine } from "@/lib/joined-allocation-cut";
import { accountsAgreeWithCategories, getAssignBalanceByScope, getCategoryScope, monthBounds, scopeFromAccountLabel } from "@/app/components/app-utils";
import { calculateContributionStatus, contributionDue } from "@/app/components/contribution-utils";
import { mcpOperations } from "@/lib/mcp/operations";
import { contributionScope } from "@/lib/contribution-scope";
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
  const { accounts, categories: catalog, transactions, agreements, ledger } = context;
  const active = catalog.filter(category => !category.archived && !category.snoozed);
  const categories = catalog.filter(category => !category.archived);
  const agreement = agreements.find(a => a.month === month);
  if (!agreement) return { reason: "no-agreement" } as const;
  if (Object.values(agreement.planAdditions ?? {}).some(entry => entry.state === "funding"))
    return { reason: "plan-in-progress" } as const;
  // Use the same reconciliation tolerance and catalog scope as the warning.
  // Keep the actual before/after gap check below exact to the cent.
  if (!accountsAgreeWithCategories(accounts, active)) return { reason: "refresh" } as const;
  const joinedAccounts = accounts.filter(a => !/saving/i.test(a.label) && scopeFromAccountLabel(a.label) === "joint");
  if (!joinedAccounts.length || joinedAccounts.some(account => {
    const jars = categories.filter(category => id(category.defaultAccount) === id(account.id));
    return !Number.isFinite(account.balance) || !Number.isFinite(account.readyToAssign) || jars.some(jar => !Number.isFinite(jar.available));
  })) return { reason: "refresh" } as const;
  const assigned = new Map<string, { categoryId: string; total: number; accountId: string | null; holderIds: Set<string>; revisions: string[] }>();
  for (const row of funds) {
    const p = row.properties;
    const categoryId = p.Category?.relation?.[0]?.id;
    if (!categoryId) continue;
    const accountId = p["🏦 Accounts"]?.relation?.[0]?.id ?? null;
    const key = id(categoryId);
    const item = assigned.get(key) ?? { categoryId, total: 0, accountId, holderIds: new Set<string>(), revisions: [] as string[] };
    item.total = Number.isFinite(p.Planned?.number) ? money(item.total + (p.Reverse?.checkbox ? -1 : 1) * p.Planned.number) : NaN;
    item.holderIds.add(id(accountId));
    item.revisions.push(`${row.id}:${row.last_edited_time}:${p.Planned?.number}:${Boolean(p.Reverse?.checkbox)}`);
    assigned.set(key, item);
  }
  const monthlySummary = {
    ...bounds, month, contributionAgreements: agreements, assignedByCategory: Array.from(assigned.values()),
    totalAssigned: 0, totalSpent: 0, spentByCategory: [],
  };
  const currentTx = transactions.filter(t => t.date >= bounds.start && t.date <= bounds.end);
  const contributionStatus = (nextAccounts: typeof accounts, nextCategories: typeof categories) =>
    calculateContributionStatus({ accounts: nextAccounts, categories: nextCategories, transactions: currentTx,
      debtTransactions: transactions, debtCategories: catalog, monthlySummary });
  const status = contributionStatus(accounts, categories);
  if (!status) return { reason: "refresh" } as const;
  const reserve = money(ledger.outstanding.anas + ledger.outstanding.salma);
  const due = { anas: contributionDue(status, "anas"), salma: contributionDue(status, "salma") };
  const gap = money(reserve - getAssignBalanceByScope(accounts, due).joint);
  if (!validMoney(gap) || Math.round(gap) <= 0) return { reason: "refresh" } as const;
  const earmarked = earmarkedByCategory(deriveOccurrences(bills.schedules, bills.payments, day, month), bounds.end);
  const preview: AllocationCutPreview = { month, gap, afterGap: 0, version: agreement.version, choices: [] };
  const holding = new Map<string, string>();
  const eligible: Array<Omit<CombinedCutLine, "afterAvailable" | "amount"> & { cap: number }> = [];
  const projectsToZero = (cuts: CombinedCutLine[]) => {
    const byAccount = new Map<string, number>();
    for (const cut of cuts) {
      const holder = holding.get(cut.categoryId);
      if (!holder) return false;
      byAccount.set(holder, (byAccount.get(holder) ?? 0) + cents(cut.amount));
    }
    const afterAccounts = accounts.map(account => {
      const increase = byAccount.get(account.id);
      return increase ? { ...account, readyToAssign: money(account.readyToAssign! + increase / 100) } : account;
    });
    const afterByCategory = new Map(cuts.map(cut => [cut.categoryId, cut.afterAvailable]));
    const afterCategories = categories.map(category => afterByCategory.has(category.id)
      ? { ...category, available: afterByCategory.get(category.id)! } : category);
    const projected = contributionStatus(afterAccounts, afterCategories);
    if (!projected) return false;
    const afterDue = { anas: contributionDue(projected, "anas"), salma: contributionDue(projected, "salma") };
    return cents(afterDue.anas) === cents(due.anas) && cents(afterDue.salma) === cents(due.salma) &&
      cents(getAssignBalanceByScope(afterAccounts, afterDue).joint - reserve) === 0;
  };
  for (const cat of categories) {
    const fund = assigned.get(id(cat.id));
    const account = accounts.find(a => id(a.id) === id(cat.defaultAccount));
    if (!account || account.readyToAssign == null || account.balance == null ||
        getCategoryScope(cat, accounts) !== "joint" || scopeFromAccountLabel(account.label) !== "joint" || /saving/i.test(account.label) ||
        cat.archived || cat.snoozed || isSavingsCategory(cat) || !cat.type.some((type: string) => type.trim().toLowerCase() === "wants") ||
        (earmarked[id(cat.id)] ?? 0) > 0 || !fund || fund.holderIds.size !== 1 || !fund.holderIds.has(id(account.id)) ||
        cat.available == null || !Number.isFinite(fund.total)) continue;
    const cap = money(Math.min(cat.available, fund.total));
    if (cap <= 0) continue;
    const jar = { categoryId: cat.id, name: cat.name, available: money(cat.available), revision: digest(fund.revisions.sort()) };
    holding.set(cat.id, account.id);
    eligible.push({ ...jar, cap });
    const afterAvailable = fullAllocationCut(gap, cat.available, fund.total);
    if (afterAvailable != null && projectsToZero([{ ...jar, amount: gap, afterAvailable }])) preview.choices.push({ ...jar, afterAvailable });
  }
  if (!preview.choices.length) {
    const combined = suggestCombinedCut(gap, eligible);
    if (combined && projectsToZero(combined)) preview.combined = combined;
  }
  preview.choices.sort((a,b) => b.available - a.available || a.name.localeCompare(b.name));
  return { preview, holding };
}

export async function GET(req: NextRequest) {
  const token = process.env.NOTION_TOKEN;
  const month = req.nextUrl.searchParams.get("month");
  if (month !== billToday().slice(0, 7)) return reply({ preview: null, reason: "month" });
  if (!token || !enabled()) return reply({ preview: null, reason: "unavailable" });
  try {
    const result = await readPreview(token, month);
    return "reason" in result ? reply({ preview: null, reason: result.reason }) : reply({ preview: result.preview });
  }
  catch { return reply({ error: "Couldn’t verify a cut right now." }, 503); }
}

function validCombinedInput(input: CombinedCutInput) {
  return input.month === billToday().slice(0, 7) && validId(input.version) && validMoney(input.gap) &&
    Array.isArray(input.cuts) && input.cuts.length >= 2 && input.cuts.length <= MAX_COMBINED_CUTS &&
    input.cuts.every(cut => cut && validId(cut.categoryId) && validMoney(cut.available) &&
      validMoney(cut.amount) && cut.amount <= cut.available && typeof cut.revision === "string" && /^[a-f0-9]{64}$/.test(cut.revision)) &&
    new Set(input.cuts.map(cut => id(cut.categoryId))).size === input.cuts.length &&
    input.cuts.reduce((sum, cut) => sum + cents(cut.amount), 0) === cents(input.gap);
}

async function saveCombined(token: string, input: CombinedCutInput) {
  if (!validCombinedInput(input)) return reply({ error: "Refresh and review the cuts again." }, 400);
  // Stable across browser/transport retries. Store only the identity in the operation ledger.
  const fingerprint = digest([input.month, input.version, input.gap,
    input.cuts.map(cut => [id(cut.categoryId), cut.amount, cut.available, cut.revision])]);
  const operation = `joined-cut-${fingerprint}`;
  try {
    const result = await mcpOperations().once(contributionScope(token), operation, "joined_shortfall_cut", { fingerprint }, async () => {
      const fresh = await readPreview(token, input.month);
      const checked = verifyCombinedCut(fresh.preview, input);
      if (!checked || !fresh.holding) return { saved: false, stale: true };
      const holders = fresh.holding;
      // Notion writes one row at a time. Stop at the first unknown outcome; do not
      // replay, continue, or send a compensating write on an ambiguous failure.
      for (const [index, cut] of checked.entries()) {
        const holder = holders.get(cut.categoryId);
        if (!holder) throw new Error("The holding account could not be confirmed.");
        const title = `Joined gap cut ${fingerprint} ${index + 1}/${checked.length}`;
        const { data } = await notionFetchJson<{ id?: string }>(token, "/pages", { method: "POST", retries: 0, body: {
          parent: { database_id: FUNDS_DB },
          properties: {
            Name: { title: [{ text: { content: title } }] }, Date: { date: { start: input.month + "-01" } },
            Category: { relation: [{ id: cut.categoryId }] }, "🏦 Accounts": { relation: [{ id: holder }] },
            Planned: { number: cut.amount }, "Assignment Type": { select: { name: "Additional" } }, Reverse: { checkbox: true },
          },
        } });
        if (!data?.id) throw new Error("The cut was not acknowledged.");
      }
      return { saved: true };
    }, new Date().toISOString());
    return result.saved === true ? reply({ saved: true }) : reply({ error: "The budget changed. Refresh and review the cuts again." }, 409);
  } catch {
    return reply({ error: "Couldn’t confirm all cuts. Check Budget activity before trying again." }, 503);
  }
}

export const POST = withMirrorMutation(async (req: NextRequest) => {
  const token = process.env.NOTION_TOKEN;
  if (!token || !enabled()) return reply({ error: "Allocation changes are unavailable. Nothing changed." }, 503);
  const input: (AllocationCutInput & { cuts?: never }) | CombinedCutInput | null = await req.json().catch(() => null);
  if (input && typeof input === "object" && "cuts" in input) return saveCombined(token, input as CombinedCutInput);
  const single = input as AllocationCutInput | null;
  if (!single || single.month !== billToday().slice(0, 7) || !validId(single.categoryId) ||
      !validId(single.version) || typeof single.revision !== "string" || !/^[a-f0-9]{64}$/.test(single.revision) || !validMoney(single.gap) || !validMoney(single.expectedAvailable)) {
    return reply({ error: "Refresh the funding amounts and review the cut again." }, 400);
  }
  // A reviewed snapshot gets one stable write identity, even across a page reload.
  const title = `Joined gap cut ${digest([single.month, single.version, id(single.categoryId), single.gap, single.expectedAvailable, single.revision])}`;
  const existing = () => queryDatabaseAll(token, FUNDS_DB, { filter: { property: "Name", title: { equals: title } } });
  function matches(rows: any[]) {
    const p = rows[0]?.properties;
    return rows.length === 1 && p.Reverse?.checkbox && p.Planned?.number === single!.gap &&
      p.Date?.date?.start?.slice(0, 7) === single!.month && id(p.Category?.relation?.[0]?.id) === id(single!.categoryId);
  }
  try {
    const rows = await existing();
    if (rows.length) return matches(rows) ? reply({ saved: true }) : reply({ error: "This cut needs review before continuing." }, 409);
    const fresh = await readPreview(token, single.month);
    const choice = verifyReviewedCut(fresh.preview ?? null, single);
    const holder = choice && fresh.holding?.get(choice.categoryId);
    if (!holder) return reply({ error: "The balance or available allocation changed. Refresh and review the cut again." }, 409);
    try {
      await notionFetchJson(token, "/pages", { method: "POST", retries: 0, body: {
        parent: { database_id: FUNDS_DB },
        properties: {
          Name: { title: [{ text: { content: title } }] }, Date: { date: { start: single.month + "-01" } },
          Category: { relation: [{ id: single.categoryId }] }, "🏦 Accounts": { relation: [{ id: holder }] },
          Planned: { number: single.gap }, "Assignment Type": { select: { name: "Additional" } }, Reverse: { checkbox: true },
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
