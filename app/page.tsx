"use client";
import { runwayWindow } from "./components/category-runway";

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import type { AccountHistorySnapshot } from "@/lib/account-history";
import { getFinancialReadRevision, setReadOwner, fetchApiJson, fetchMonthlyData, monthlyDataUrl, readSavedApiJson, fetchHistoryData, historyReadUrls, invalidateFinancialReads, restartFinancialReads, loadHomeData, type MonthlyData } from "@/lib/app-data";
import { getPlanningMonth, getNextMonth, type PlanningFund } from "@/lib/planning-month";
import { createCategorySuggester } from "@/lib/category-suggest";
import { AppShell } from "./components/AppShell";
import { Button } from "./components/ui/Button";
import "./components/screen-components.css";
import { toastDuration, type ToastMessage, type ToastOptions } from "./components/ui/Toast";
import { KeptScreen } from "./components/ui/KeptScreen";
import { BillsSection } from "./components/BillsSection";
import { billRemaining, deriveOccurrences, earmarkedByCategory, normalizedId, type BillsData } from "@/lib/bills";
import { billShortfalls, habitSuggestions, type DueBill } from "@/lib/suggestions";
import { useBalanceChecks } from "./components/useBalanceChecks";
import { PendingBalanceChecks, balanceChecksToReview } from "./components/BalanceChecks";
import { accountKey, checkedFundsAfter } from "../lib/balance-checks";
import { HomeScreen } from "./components/HomeScreen";

const ReflectScreen = lazy(() => import("./components/ReflectScreen").then(m => ({ default: m.ReflectScreen })));
import { CategoriesScreen } from "./components/CategoriesScreen";
const AddTransactionSheet = dynamic(() => import("./components/AddTransactionSheet").then(m => m.AddTransactionSheet));
const AccountIncomeSheet = dynamic(() => import("./components/AccountIncomeSheet").then(m => m.AccountIncomeSheet));
const AccountTransferSheet = dynamic(() => import("./components/AccountTransferSheet").then(m => m.AccountTransferSheet));
const CategoryDetailsSheet = dynamic(() => import("./components/CategoryDetailsSheet").then(m => m.CategoryDetailsSheet));
const CategoryManageSheet = dynamic(() => import("./components/CategoryManageSheet").then(m => m.CategoryManageSheet));
const SavingsWithdrawSheet = dynamic(() => import("./components/SavingsWithdrawSheet").then(m => m.SavingsWithdrawSheet));
const ManageScreen = dynamic(() => import("./components/ManageScreen").then(m => m.ManageScreen));
const AccountDetailsSheet = dynamic(() => import("./components/AccountDetailsSheet").then(m => m.AccountDetailsSheet));
const RebalanceSheet = lazy(() => import("./components/RebalanceSheet").then(m => ({ default: m.RebalanceSheet })));
import { RebalancePending, rebalanceGate } from "./components/RebalancePending";
import { calculateMonthPlanCapacity, getPlanningSplit, planCost, type PlanAmounts } from "./components/month-plan-capacity";
const MonthPlanSheet = dynamic(() => import("./components/MonthPlanSheet").then(m => m.MonthPlanSheet));
const SavedPlanReceiptSheet = dynamic(() => import("./components/MonthPlanReceipt").then(m => m.SavedPlanReceiptSheet));
const TransactionDetailsSheet = dynamic(() => import("./components/TransactionDetailsSheet").then(m => m.TransactionDetailsSheet));
import { getCategoryAllocatedByScope, isSavingsCategory, scopeMonthlySummary } from "./components/wallet-utils";
import { isJointIncomeAccount, type IncomeUse } from "@/lib/joint-income";
import { couplePlanOverview, type CouplePlanOverview } from "./components/couple-hero-model";
import { overviewOwner, readHomeOverview, saveHomeOverview } from "@/lib/saved-home-overview";
import { calculateContributionStatus, contributionDue } from "./components/contribution-utils";
import { ContributionDetails, ContributionEntry } from "./components/ContributionDetails";
import { projectJointRebalance } from "../lib/rebalance-impact";
import { contributionLedger, contributionLeft as contributionLeftFor, money as contributionMoney } from "../lib/contribution-agreements";
import { proposeJoinedShortfallFix } from "../lib/joined-shortfall-fix";
import { AccountItem } from "./components/ui/AccountItem";
import { canShowHomeAccountTiles, homeAccountLabel, homeAccountsFor, homeAccountScopeFor, homeAccountViewer } from "@/lib/home-accounts";
import { fmt, scopeFromAccountLabel, withDisplayNames } from "./components/app-utils";
import { refreshZakatAfterPayment } from "./components/zakat-status";
import type { Account, AppTab, BudgetScope, Category, MonthlySummary, PendingItem, Transaction } from "./components/app-types";
import {
  categoryMatchesScope,
  categoryIdMatchesScope,
  evalExpr,
  expenseBudgetGate,
  isPastMonth,
  expenseBalancePreview,
  fmtDate,
  getCategoryScope,
  getAssignBalanceByScope,
  accountsAgreeWithCategories,
  shortfallBreakdown,
  type ShortfallPart,
  withAssignable,
  getLeftToAssignByScope,
  getBalanceByScope,
  getJointAccountUnassigned,
  isSavingsAccount,
  monthBounds,
  shiftDate,
  today,
  transactionMatchesScope,
} from "./components/app-utils";
import { AppLoadingSkeleton, ScreenLoadingSkeleton } from "./components/ui/Skeleton";

type ReflectView = "spending" | "activity";
type ReflectRead = Awaited<ReturnType<typeof fetchHistoryData>>;

type SessionUser = { notionUserId?: string; email: string | null; name: string | null; avatarUrl: string | null };

const FALLBACK_ACCOUNTS: Account[] = [];

const formatMonthInput = (dateString: string) => dateString.slice(0, 7);

const CATEGORY_CATALOG_URL = "/api/categories?includeSnoozed=true&includeArchived=true";
const ACCOUNTS_URL = "/api/accounts";
const BILLS_URL = "/api/bills";
const RECENT_TRANSACTIONS_URL = "/api/transactions?page_size=100";

export default function App() {
  const [showContributions, setShowContributions] = useState(false);
  // Which partner Contributions opens on: the one whose figure was tapped, else the signed-in person.
  // Adding starts by writing; openers that arrive with something chosen (a category, a restored draft) start in the form.
  const [addInForm, setAddInForm] = useState(false);
  // Activity's swipe right: open writing with that entry as a new line.
  const [seedLine, setSeedLine] = useState<{ source: string; id: number } | null>(null);
  const [contributionsPartner, setContributionsPartner] = useState<"anas" | "salma" | undefined>();
  const resumeContribution = useRef<"anas" | "salma" | null>(null);
  const [focusContributionRecord, setFocusContributionRecord] = useState(false);
  const closeTransferSheet = () => {
    setTransferAccount(null);
    setTransferPreset(null);
    const partner = resumeContribution.current;
    if (partner) {
      resumeContribution.current = null;
      setContributionsPartner(partner);
      setFocusContributionRecord(true);
      setShowContributions(true);
    }
  };
  const shortfallAnchor = useRef<HTMLElement | null>(null);
  const findShortfallAnchor = () => document.querySelector<HTMLElement>("[data-shortfall-trigger]");
  const openContributions = (partner?: "anas" | "salma", viaShortfall = false) => {
    shortfallAnchor.current = viaShortfall ? findShortfallAnchor() : null;
    setFocusContributionRecord(false);
    setContributionsPartner(partner); setShowContributions(true);
  };
  const [showPlanReceipt, setShowPlanReceipt] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [savedOwner, setSavedOwner] = useState<{ email: string; key: string } | null>(null);
  const [savedHome, setSavedHome] = useState<{ owner: string; month: string; overview: CouplePlanOverview | null } | null>(null);
  const [withdrawCategory, setWithdrawCategory] = useState<Category | null>(null);
  const [mode, setMode] = useState<"wife" | "husband">("husband");
  const [theme, setTheme] = useState<"system" | "light" | "dark">("system");
  const [categories, setCategories] = useState<Category[]>([]);
  const [frozenCategories, setFrozenCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>(FALLBACK_ACCOUNTS);
  const balanceChecks = useBalanceChecks();
  const [startBalanceCheck, setStartBalanceCheck] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgetTransactions, setBudgetTransactions] = useState<Transaction[]>([]);
  const [debtCategories, setDebtCategories] = useState<Category[]>([]);
  const [jointDebtTransactions, setJointDebtTransactions] = useState<Transaction[]>([]);
  const [contributionTransactions, setContributionTransactions] = useState<Transaction[]>([]);
  const [billsData, setBillsData] = useState<BillsData | null>(null);
  const [billsLoading, setBillsLoading] = useState(true);
  const [billsError, setBillsError] = useState<string | null>(null);
  const billsRequest = useRef(0);
  const [pendingItems, setPendingItems] = useState<PendingItem[]>([]);
  const [monthlySummary, setMonthlySummary] = useState<MonthlySummary>({
    start: "",
    end: "",
    totalAssigned: 0,
    totalSpent: 0,
    assignedByCategory: [],
    spentByCategory: [],
  });
  const [earlyMonthly, setEarlyMonthly] = useState<{ month: string; summary: MonthlySummary } | null>(null);
  const [loading, setLoading] = useState(true);
  const [monthLoading, setMonthLoading] = useState(true);
  const [secondaryLoading, setSecondaryLoading] = useState(true);
  const [planningReady, setPlanningReady] = useState(false);
  const [currentMonthFunds, setCurrentMonthFunds] = useState<PlanningFund[] | null>(null);
  const [openedPlanningMonth, setOpenedPlanningMonth] = useState<string | null>(null);
  const [currentPlanCapacity, setCurrentPlanCapacity] = useState<PlanAmounts | null>(null);
  const calendarMonth = formatMonthInput(today());
  const nextCalendarMonth = getNextMonth(calendarMonth);
  const [accountHistorySnapshot, setAccountHistorySnapshot] = useState<AccountHistorySnapshot | null>(null);
  const monthlySnapshot = useRef<{ month: string; data: MonthlyData; expires: number } | null>(null);
  const budgetRefresh = useRef<{ month: string; promise: Promise<void>; rerun: boolean; started: boolean } | null>(null);
  // Once opened, keep the sheet mounted for exit animations and its draft state.
  const [accountDetailsLoaded, setAccountDetailsLoaded] = useState(false);

  const [monthError, setMonthError] = useState(false);
  const monthRequest = useRef(0);
  // The month whose numbers are on screen: a refresh of that same month (after a save) keeps them visible.
  const shownMonth = useRef<string | null>(null);
  const catalogRequest = useRef(0);
  const accountsRequest = useRef(0);
  const transactionsRequest = useRef(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [financialSources, setFinancialSources] = useState<Record<string, string>>({});
  const [syncing, setSyncing] = useState(false);
  const syncTimestamp = Object.values(financialSources).sort()[0] ?? null;
  useEffect(() => {
    const handler = (event: Event) => {
      const { url, syncedAt } = (event as CustomEvent<{ url: string; syncedAt: string | null }>).detail;
      setFinancialSources(previous => {
        if ((previous[url] ?? null) === syncedAt) return previous;
        const next = { ...previous };
        if (syncedAt) next[url] = syncedAt; else delete next[url];
        return next;
      });
    };
    window.addEventListener("finance-data-source", handler);
    return () => window.removeEventListener("finance-data-source", handler);
  }, []);
  const [refreshState, setRefreshState] = useState<"idle" | "updating" | "stale">("idle");
  /** Bumped on every save, so Home's jar winks once. */
  const [savedWink, setSavedWink] = useState(0);
  /** Money moved (Rebalance applied, a transfer between accounts): the jar behind the closing sheet plays a comet once. */
  const [moneyMoved, setMoneyMoved] = useState<{ kind: "comet"; id: number } | null>(null);
  const playMoneyMoved = () => window.setTimeout(() => setMoneyMoved({ kind: "comet", id: Date.now() }), 250);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [budgetRefreshing, setBudgetRefreshing] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [tab, setTab] = useState<AppTab>("home");
  // Screens stay mounted once visited (KeptScreen), so a tab switch shows them instead of rebuilding them.
  // Recorded during render so the first visit mounts in the same update as the switch (view transitions need that).
  const visitedTabsRef = useRef(new Set<AppTab>([tab]));
  visitedTabsRef.current.add(tab);
  const visitedTabs = visitedTabsRef.current;
  // Fetch Reflect's code once the app is idle, so its first visit swaps lights instead of blanking while it loads.
  useEffect(() => { const timer = window.setTimeout(() => { void import("./components/ReflectScreen"); }, 2500); return () => window.clearTimeout(timer); }, []);
  const [budgetScope, setBudgetScope] = useState<BudgetScope>("joint");
  const [nextMonthFunds, setNextMonthFunds] = useState<{ categoryId: string; planned: number; reverse?: boolean }[]>([]);
  const monthStartPlannerMonth = useMemo(() => {
    if (currentMonthFunds === null) return null;
    const normalize = (id: string) => id.replace(/-/g, "").toLowerCase();
    const scopedIds = new Set([...categories, ...frozenCategories]
      .filter(category => getCategoryScope(category, accounts) === budgetScope)
      .map(category => normalize(category.id)));
    return getPlanningMonth(calendarMonth, currentMonthFunds.filter(fund => scopedIds.has(normalize(fund.categoryId))));
  }, [calendarMonth, currentMonthFunds, categories, frozenCategories, accounts, budgetScope]);
  const planningFunds = useMemo(() => monthStartPlannerMonth === calendarMonth ? currentMonthFunds ?? [] : nextMonthFunds, [monthStartPlannerMonth, calendarMonth, currentMonthFunds, nextMonthFunds]);
  const [homeMonth, setHomeMonth] = useState(formatMonthInput(today()));
  const [showAddModal, setShowAddModal] = useState(false);
  const transactionSaveBusy = useRef(false);
  const [recurringRepeat, setRecurringRepeat] = useState<"None" | "Monthly" | "Yearly">("None");
  const [recurringBillId, setRecurringBillId] = useState<string | null>(null);
  const [incomeUse, setIncomeUse] = useState<IncomeUse>("contributions");
  const [transactionType, setTransactionType] = useState<"Expense" | "Income">("Expense");
  const [showCategoryDetails, setShowCategoryDetails] = useState(false);
  const [detailsCategory, setDetailsCategory] = useState<Category | null>(null);
  const [showRebalance, setShowRebalance] = useState(false);
  const [jointFundingOpen, setJointFundingOpen] = useState(false);
  const [showManageScreen, setShowManageScreen] = useState(false);
  const [fundingAccountId, setFundingAccountId] = useState<string | null>(null);
  // Wide screens show Accounts as list and detail: the selected account renders into the panel's pane.
  const [accountsWide, setAccountsWide] = useState(false);
  const [accountsPane, setAccountsPane] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1100px)");
    const sync = () => setAccountsWide(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  const [showMonthStartPlanner, setShowMonthStartPlanner] = useState(false);
  const [categoryManageMode, setCategoryManageMode] = useState<"fund" | "create" | "edit" | null>(null);
  const [categoryManageCategory, setCategoryManageCategory] = useState<Category | null>(null);
  const [categoryManageDefaultType, setCategoryManageDefaultType] = useState<string | undefined>(undefined);
  const [incomeAccount, setIncomeAccount] = useState<Account | null>(null);
  const [transferAccount, setTransferAccount] = useState<Account | null>(null);
  const [transferPreset, setTransferPreset] = useState<{ toAccountId: string; amount: number; note: string; context?: { title:string; detail:string } } | null>(null);
  const [detailsAccount, setDetailsAccount] = useState<Account | null>(null);
  useEffect(() => { if (detailsAccount) setAccountDetailsLoaded(true); }, [detailsAccount]);
  const [editingTransactionId, setEditingTransactionId] = useState<string | null>(null);
  const [editingActivity, setEditingActivity] = useState<{ source: "account" | "category"; transaction: Transaction } | null>(null);
  const [categoryTransactionRevision, setCategoryTransactionRevision] = useState(0);
  const [editingOriginal, setEditingOriginal] = useState<{ amount: number; accountId: string; categoryId: string | null } | null>(null);
  const [detailsTransaction, setDetailsTransaction] = useState<Transaction | null>(null);
  const [archivedTransaction, setArchivedTransaction] = useState<Transaction | null>(null);
  const [archiveStatus, setArchiveStatus] = useState<"idle" | "archiving" | "archived" | "restoring" | "error">("idle");

  const [amount, setAmount] = useState("");
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [date, setDate] = useState(today());
  const [catSearch, setCatSearch] = useState("");
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showCatPicker, setShowCatPicker] = useState(false);
  const [showAccountPicker, setShowAccountPicker] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [draftOffer, setDraftOffer] = useState<{ amount: string; name: string; accountId: string; categoryId: string; date: string; scope: BudgetScope; timestamp: number; repeat?: "None" | "Monthly" | "Yearly" } | null>(null);

  const [microToast, setMicroToast] = useState<ToastMessage | null>(null);
  const toastIdRef = useRef(0);
  const [lastUsedCatId, setLastUsedCatId] = useState("");
  const [displayedBalance, setDisplayedBalance] = useState<number | null>(null);
  const [historyStartMonth, setHistoryStartMonth] = useState(formatMonthInput(today()));
  const [reflectView, setReflectView] = useState<ReflectView>("spending");
  const historyRequest = useRef(0);
  const [historyMonth, setHistoryMonth] = useState(formatMonthInput(today()));
  const [reflectReads, setReflectReads] = useState<{ key: string; data: ReflectRead; revision: number; expires: number }[]>([]);
  const [planComparison, setPlanComparison] = useState<{ key: string; summary: MonthlySummary; revision: number; expires: number } | null>(null);
  const [comparisonFailed, setComparisonFailed] = useState<string | null>(null);
  const [comparisonAttempt, setComparisonAttempt] = useState(0);
  const [historyPendingKey, setHistoryPendingKey] = useState<string | null>(null);
  const [historyIssue, setHistoryIssue] = useState<{ key: string; message: string } | null>(null);
  const reflectOwner = sessionUser?.notionUserId ?? sessionUser?.email;
  const reflectKey = JSON.stringify([reflectOwner, budgetScope, historyStartMonth, historyMonth]);
  const lastRead = reflectReads.find(entry => entry.key === reflectKey);
  const cachedReflect = lastRead?.data;
  const historyTransactions = cachedReflect?.transactions ?? [];
  const historySummary = cachedReflect?.summary ?? (planComparison?.key === reflectKey ? planComparison.summary : null);
  const historyError = historyIssue?.key === reflectKey ? historyIssue.message : null;
  const historyWritable = !!lastRead && lastRead.revision === getFinancialReadRevision() && !historyError && historyPendingKey !== reflectKey;
  const historyLoading = !cachedReflect && !historyError;
  const [corpus, setCorpus] = useState<{ description: string; categoryId: string }[]>([]);
  const [suggestedCatId, setSuggestedCatId] = useState<string | null>(null);
  const initialAcctApplied = useRef(false);
  const initialCatApplied = useRef(false);
  const initialLoadComplete = useRef(false);
  const coreReady = useRef(false);
  const rebalanceReturnToAdd = useRef(false);
  const suggestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const balanceAnimRef = useRef<number | null>(null);
  const dateRef = useRef<HTMLDivElement>(null);
  const catRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  // Resolve identity from localStorage after hydration — runs only on client
  useEffect(() => {
    const saved = localStorage.getItem("identity");
    const savedScope = localStorage.getItem("budgetScope");
    if (saved === "wife" || saved === "husband") {
      setMode(saved);
      document.documentElement.dataset.mode = saved;
    } else {
      document.documentElement.dataset.mode = "husband";
    }
    if (savedScope === "joint" || savedScope === "anas" || savedScope === "salma") {
      setBudgetScope(savedScope);
    }
    const savedTheme = localStorage.getItem("theme");
    if (savedTheme === "dark" || savedTheme === "light") setTheme(savedTheme);
    setMounted(true);
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/auth/session", { cache: "no-store", signal: AbortSignal.timeout(4000) })
      .then(response => response.ok ? response.json() : null)
      .catch(() => null)
      .then(async data => {
        const identity = data?.user?.notionUserId || data?.user?.email;
        const owner = identity ? await overviewOwner(identity) : null;
        if (!active) return;
        setReadOwner(owner);
        setSessionUser(data?.user ?? null);
        setSessionReady(true);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (mode) document.documentElement.dataset.mode = mode;
  }, [mode]);

  // Selected states take the wallet's colour (--select-* tokens in globals.css).
  useEffect(() => {
    document.documentElement.dataset.scope = budgetScope;
  }, [budgetScope]);

  const selectTheme = useCallback((next: "system" | "light" | "dark") => {
    setTheme(next);
    localStorage.setItem("theme", next);
  }, []);

  useEffect(() => {
    // Don't overwrite the pre-paint choice with the initial React "system" default.
    if (!mounted) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const resolved = theme === "system" ? (media.matches ? "dark" : "light") : theme;
      document.documentElement.dataset.theme = resolved;
      const color = resolved === "dark" ? "#0c0d0b" : "#ffffff";
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach(meta => { meta.content = color; });
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [mounted, theme]);

  useEffect(() => {
    if (!mounted) return;
    localStorage.setItem("budgetScope", budgetScope);
  }, [budgetScope, mounted]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current);
    };
  }, []);

  /** The app's one toast (ui/Toast.tsx). A number second argument is the old duration form. */
  const showToast = (msg: string, options: number | ToastOptions = {}) => {
    const opts: ToastOptions = typeof options === "number" ? { duration: options } : options;
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastIdRef.current += 1;
    setMicroToast({ id: toastIdRef.current, message: msg, tone: opts.tone, action: opts.action });
    toastTimerRef.current = setTimeout(() => setMicroToast(null), toastDuration(opts));
  };

  const fetchTransactions = async () => {
    const request = ++transactionsRequest.current;
    const data = await fetchApiJson<{ transactions?: Transaction[] }>(RECENT_TRANSACTIONS_URL);
    if (request !== transactionsRequest.current) return;
    applyTransactions(data);
  };
  const applyTransactions = (data: { transactions?: Transaction[] }) => {
    const txns: Transaction[] = data.transactions ?? [];
    setTransactions(txns);
    let hasCorpus = false;
    try { hasCorpus = Boolean(localStorage.getItem("expenseCorpus")); } catch {}
    if (!hasCorpus) {
      const entries = txns.slice(0, 50).filter(t => t.name && t.category)
        .map(t => ({ description: t.name, categoryId: t.category! }));
      setCorpus(entries);
      try { localStorage.setItem("expenseCorpus", JSON.stringify(entries)); } catch {}
    }
    const latestCat = txns.find(t => (!t.type || t.type === "Expense") && t.category)?.category;
    if (latestCat) setLastUsedCatId(latestCat);
  };

  const fetchHistoryTransactions = useCallback(async (startMonth: string, endMonth = startMonth) => {
    const request = ++historyRequest.current;
    const revision = getFinancialReadRevision();
    const key = JSON.stringify([reflectOwner, budgetScope, startMonth, endMonth]);
    setHistoryPendingKey(key);
    setHistoryIssue(null);
    try {
      const data = await fetchHistoryData({ startMonth, endMonth, snapshot: monthlySnapshot.current });
      if (request === historyRequest.current) {
        const entry = { key, data, revision, expires: Date.now() + 15000 };
        setReflectReads(previous => [entry, ...previous.filter(other => other.key !== key)].slice(0, 8));
      }
    } catch (error) {
      if (request === historyRequest.current) setHistoryIssue({ key, message: error instanceof Error ? error.message : "Could not load Reflect" });
      throw error;
    } finally {
      if (request === historyRequest.current) setHistoryPendingKey(null);
    }
  }, [reflectOwner, budgetScope]);

  useEffect(() => {
    if (tab !== "history" || !sessionReady) return;
    if (lastRead && lastRead.expires > Date.now() && lastRead.revision === getFinancialReadRevision()) return;
    void fetchHistoryTransactions(historyStartMonth, historyMonth).catch(() => {});
    // Revalidate on navigation. Completing this read must not start a second one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, historyStartMonth, historyMonth, fetchHistoryTransactions, sessionReady]);

  useEffect(() => {
    if (tab !== "history" || reflectView !== "spending" || !historyMonth || historyMonth !== historyStartMonth || cachedReflect?.summary) return;
    const revision = getFinancialReadRevision();
    if (planComparison?.key === reflectKey && planComparison.revision === revision && planComparison.expires > Date.now()) return;
    let active = true;
    setComparisonFailed(null);
    const save = (summary: MonthlySummary) => {
      if (active && revision === getFinancialReadRevision()) setPlanComparison({ key: reflectKey, summary, revision, expires: Date.now() + 15000 });
    };
    const cached = monthlySnapshot.current;
    if (cached?.month === historyMonth && cached.expires > Date.now()) {
      save(cached.data.summary);
    } else {
      // Share Home's in-flight month read. Other months need only the comparison totals.
      const url = monthlyDataUrl(historyMonth);
      const comparisonUrl = historyMonth === homeMonth ? url : url.replace("&includeTransactions=true", "");
      void fetchApiJson<{ summary: MonthlySummary }>(comparisonUrl, 0).then(({ summary }) => save(summary))
        .catch(() => { if (active) setComparisonFailed(reflectKey); });
    }
    return () => { active = false; };
  }, [tab, reflectView, historyMonth, historyStartMonth, homeMonth, reflectKey, cachedReflect?.summary, comparisonAttempt, planComparison]);

  const fetchMonthlySummary = async (month?: string) => {
    const request = ++monthRequest.current;
    const target = month ?? formatMonthInput(today());
    if (shownMonth.current !== target) setMonthLoading(true);
    setMonthError(false);
    let fullReceived = false;
    if (shownMonth.current !== target) {
      // The month-only read never populates funding, contribution or repayment state.
      void fetchMonthlyData(target).then(data => {
        const { summary } = data;
        if (request === monthRequest.current && !fullReceived && summary.start === monthBounds(`${target}-01`).start) {
          setEarlyMonthly({ month: target, summary });
          if (Array.isArray(data.transactions) && summary.end === monthBounds(`${target}-01`).end) {
            monthlySnapshot.current = { month: target, data, expires: Date.now() + 15000 };
            setAccountHistorySnapshot({ month: target, transactions: data.transactions });
          }
        }
      }).catch(() => { /* The full read remains the fallback and owns errors. */ });
    }
    try {
      const activityUrl = spendingActivityUrl();
      const activityRevision = getFinancialReadRevision();
      const activityRead = target === formatMonthInput(today())
        ? fetchApiJson<{ transactions: Transaction[] }>(activityUrl).catch(() => null)
        : Promise.resolve(null);
      const data = await fetchMonthlyData(target, target, true);
      if (request !== monthRequest.current) return;
      fullReceived = true;
      setEarlyMonthly(null);
      monthlySnapshot.current = { month: target, data, expires: Date.now() + 15000 };
      applyMonthlyData(target, data);
      shownMonth.current = target;
      // Runway hints are optional. The verified ledger must not wait for them.
      void activityRead.then(activity => {
        if (request === monthRequest.current && activityRevision === getFinancialReadRevision()) {
          setBudgetTransactions(activity?.transactions ?? []);
        }
      });
    } catch (error) {
      if (request === monthRequest.current) setMonthError(true);
      throw error;
    } finally {
      if (request === monthRequest.current) setMonthLoading(false);
    }
  };
  const spendingActivityUrl = () => {
    const spendingWindow = runwayWindow(today());
    return `/api/transactions?start=${spendingWindow.start}&end=${spendingWindow.end}`;
  };
  const applyMonthlyData = (target: string, data: MonthlyData) => {
      const { start, end } = monthBounds(`${target}-01`);
      if (target === formatMonthInput(today())) setCurrentMonthFunds(data.funds ?? []);
      setContributionTransactions(data.transactions ?? []);
      if (data.summary?.start === start && data.summary?.end === end && Array.isArray(data.transactions)) {
        setAccountHistorySnapshot({ month: target, transactions: data.transactions });
      }
      setJointDebtTransactions(data.jointDebtTransactions ?? []);
      setMonthlySummary({
        contributionAgreements: data.summary.contributionAgreements,
        contributionError: data.summary.contributionError,
        start,
        end,
        totalAssigned: data.summary?.totalAssigned ?? 0,
        totalSpent: data.summary?.totalSpent ?? 0,
        assignedByCategory: data.summary?.assignedByCategory ?? [],
        spentByCategory: data.summary?.spentByCategory ?? [],
      });
  };

  const fetchBills = async () => {
    const request = ++billsRequest.current;
    setBillsLoading(true);
    try {
      const data = await fetchApiJson<BillsData>(BILLS_URL);
      if (request === billsRequest.current) { setBillsData(data); setBillsError(null); }
    } catch (error) {
      if (request === billsRequest.current) setBillsError(error instanceof Error ? error.message : "Could not load bills");
      throw error;
    } finally { if (request === billsRequest.current) setBillsLoading(false); }
  };

  const fetchPending = async () => {
    try {
      const cached = localStorage.getItem("pendingItems");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) setPendingItems(parsed);
      }
    } catch {}
    const data = await fetchApiJson<{ items: PendingItem[] }>("/api/pending");
    if (Array.isArray(data.items)) {
      setPendingItems(data.items);
      try { localStorage.setItem("pendingItems", JSON.stringify(data.items)); } catch {}
    }
  };

  const fetchCategories = () => fetchCategoryCatalog();

  const fetchCategoryCatalog = async () => {
    const request = ++catalogRequest.current;
    const data = await fetchApiJson<{ categories?: Category[] }>(CATEGORY_CATALOG_URL);
    if (request !== catalogRequest.current) return;
    applyCategoryCatalog(data);
  };
  const applyCategoryCatalog = (data: { categories?: Category[] }) => {
    const catalog: Category[] = data.categories ?? [];
    setDebtCategories(catalog);
    const active = catalog.filter((category) => !category.snoozed && !category.archived);
    setCategories(active);
    setFrozenCategories(catalog.filter((category) => category.snoozed && !category.archived));
    // An in-flight catalog read must not overwrite the category just loaded by an editor.
    if (active.length > 0) setCategoryId(current => current || active[0].id);
  };

  const fetchAccounts = async (refreshChecks = true) => {
    const request = ++accountsRequest.current;
    const data = await fetchApiJson<{ accounts?: Account[] }>(ACCOUNTS_URL);
    if (request === accountsRequest.current) { setAccounts(withDisplayNames(data.accounts ?? [])); if (refreshChecks) void balanceChecks.refresh(); }
  };


  useEffect(() => {

    if (!sessionReady) return;
    let cancelled = false;
    // First open: show the last good answers kept on this device at once, marked
    // as updating, while the live read runs. Skipped when any essential is missing.
    const showSavedData = () => {
      if (coreReady.current) return;
      const catalog = readSavedApiJson<{ categories?: Category[] }>(CATEGORY_CATALOG_URL);
      const savedAccounts = readSavedApiJson<{ accounts?: Account[] }>(ACCOUNTS_URL);
      if (!catalog || !savedAccounts) return;
      applyCategoryCatalog(catalog.data);
      setAccounts(withDisplayNames(savedAccounts.data.accounts ?? []));
      const recent = readSavedApiJson<{ transactions?: Transaction[] }>(RECENT_TRANSACTIONS_URL);
      if (recent) applyTransactions(recent.data);
      const bills = readSavedApiJson<BillsData>(BILLS_URL);
      if (bills) setBillsData(bills.data);
      const month = homeMonth;
      const monthly = readSavedApiJson<MonthlyData>(monthlyDataUrl(month, month, true));
      if (monthly) applyMonthlyData(month, monthly.data);
      const activity = month === formatMonthInput(today()) ? readSavedApiJson<{ transactions: Transaction[] }>(spendingActivityUrl()) : null;
      if (activity) setBudgetTransactions(activity.data.transactions ?? []);
      coreReady.current = true;
    };
    const loadLiveData = async () => {
      try {
        showSavedData();
        setLoading(!coreReady.current);
        setRefreshState(coreReady.current ? "updating" : "idle");
        setRefreshError(null);
        setLoadError(null);
        setSecondaryLoading(true);
        const results = await loadHomeData({
          essentials: [fetchCategoryCatalog, () => fetchAccounts(false)],
          parallel: [() => fetchMonthlySummary(homeMonth), fetchBills, fetchTransactions],
          onReady: () => { if (cancelled) return; coreReady.current = true; initialLoadComplete.current = true; setLoading(false); },
          secondary: [fetchPending, fetchNextMonthFunds],
        });
        if (cancelled) return;
        const failure = results.find(result => result.status === "rejected");
        setRefreshError(failure?.status === "rejected" && failure.reason instanceof Error ? failure.reason.message : null);
        setRefreshState(failure ? "stale" : "idle");
      } catch (error) {
        if (cancelled) return;
        console.error("[app] Could not load live data:", error);
        if (coreReady.current) { setRefreshState("stale"); setRefreshError(error instanceof Error ? error.message : null); }
        else setLoadError(error instanceof Error ? error.message : "Could not load financial data");
      } finally {
        if (cancelled) return;
        initialLoadComplete.current = coreReady.current;
        setSecondaryLoading(false);
        setLoading(false);
      }
    };

    void loadLiveData();
    return () => { cancelled = true; };
  }, [loadAttempt, sessionReady]);

  useEffect(() => {
    if (!mounted || !categories.length || !accounts.length) return;
    try {
      const raw = localStorage.getItem(`expenseDraft:v1:${mode}`);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.version !== 1 || Date.now() - Number(parsed.timestamp) > 7 * 86400000) {
        localStorage.removeItem(`expenseDraft:v1:${mode}`);
        return;
      }
      setDraftOffer(parsed);
    } catch {}
  }, [mounted, mode, categories.length, accounts.length]);

  useEffect(() => {
    if (!mounted || !showAddModal || editingTransactionId || draftOffer) return;
    const payload = { version: 1, timestamp: Date.now(), amount, name, accountId, categoryId, date, scope: budgetScope, repeat: recurringRepeat };
    if (!amount && !name) return;
    try { localStorage.setItem(`expenseDraft:v1:${mode}`, JSON.stringify(payload)); } catch {}
  }, [mounted, showAddModal, editingTransactionId, draftOffer, amount, name, accountId, categoryId, date, budgetScope, mode, recurringRepeat]);

  // Refetch monthly summary whenever the viewed home month changes
  useEffect(() => {
    if (!initialLoadComplete.current) return;
    void fetchMonthlySummary(homeMonth).catch((error) => {
      console.error("[app] Could not refresh monthly summary:", error);
      setRefreshError(error instanceof Error ? error.message : null);
      setRefreshState("stale");
    }); // eslint-disable-line react-hooks/exhaustive-deps
  }, [homeMonth]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the open account-details sheet pointed at the freshest account snapshot
  // instead of the one captured when the sheet was opened.
  useEffect(() => {
    if (!detailsAccount) return;
    const fresh = accounts.find((a) => a.id === detailsAccount.id);
    if (fresh && fresh !== detailsAccount) setDetailsAccount(fresh);
  }, [accounts, detailsAccount]);

  useEffect(() => {
    if (initialCatApplied.current || editingTransactionId) return;
    if (!lastUsedCatId || !categories.length) return;
    const cat = categories.find((c) => c.id === lastUsedCatId);
    if (!cat) return;
    initialCatApplied.current = true;
    setCategoryId(cat.id);
  }, [lastUsedCatId, categories, editingTransactionId]);

  useEffect(() => {
    if (initialAcctApplied.current || editingTransactionId) return;
    if (!accounts.length || !categories.length || !categoryId) return;
    const cat = categories.find((c) => c.id === categoryId);
    if (!cat?.defaultAccount) {
      initialAcctApplied.current = true;
      return;
    }
    const normId = (id: string) => id.replace(/-/g, "").toLowerCase();
    const acct = accounts.find((a) => normId(a.id) === normId(cat.defaultAccount!));
    if (acct) setAccountId(acct.id);
    initialAcctApplied.current = true;
  }, [categoryId, categories, accounts, editingTransactionId]);

  useEffect(() => {
    // Defaults belong to a new expense, not an existing cross-wallet ledger row.
    if (editingTransactionId || !categories.length) return;
    const current = categories.find((category) => category.id === categoryId);
    if (current && categoryMatchesScope(current, budgetScope, accounts)) return;
    const nextCategory = categories.find((category) => categoryMatchesScope(category, budgetScope, accounts));
    if (nextCategory) setCategoryId(nextCategory.id);
  }, [budgetScope, categories, categoryId, accounts, editingTransactionId]);

  useEffect(() => {
    const raw = localStorage.getItem("expenseCorpus");
    if (raw) {
      try {
        setCorpus(JSON.parse(raw));
      } catch {}
    }
  }, []);

  const suggestFromHistory = useMemo(() => createCategorySuggester(corpus), [corpus]);
  // Descriptions by type for the Type it composer: a name saved as income before is read as income.
  const typedTypeHistory = useMemo(() => ({
    income: transactions.filter(t => t.type === "Income").map(t => t.name),
    expense: transactions.filter(t => t.type === "Expense").map(t => t.name),
  }), [transactions]);

  useEffect(() => {
    const acct = accounts.find((a) => a.id === accountId);
    if (acct?.balance != null) setDisplayedBalance(acct.balance);
    else setDisplayedBalance(null);
  }, [accountId, accounts]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-picker-popover="true"]')) return;
      if (dateRef.current && !dateRef.current.contains(e.target as Node)) setShowDatePicker(false);
      if (catRef.current && !catRef.current.contains(e.target as Node)) setShowCatPicker(false);
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setShowAccountPicker(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const animateBalance = (from: number, to: number) => {
    if (balanceAnimRef.current) cancelAnimationFrame(balanceAnimRef.current);
    const duration = 700;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      setDisplayedBalance(Math.round(from + (to - from) * ease));
      if (p < 1) balanceAnimRef.current = requestAnimationFrame(step);
    };
    balanceAnimRef.current = requestAnimationFrame(step);
  };

  const editTransaction = (transaction: Transaction) => {
    // Transfers stay read-only; expenses and income open the editor.
    const isIncome = transaction.type === "Income";
    if (transaction.type !== "Expense" && transaction.type != null && !isIncome) {
      setDetailsTransaction(transaction);
      return;
    }
    setEditingTransactionId(transaction.id);
    setStatus("idle");
    setErrorMsg("");
    setTransactionType(isIncome ? "Income" : "Expense");
    setIncomeUse(transaction.incomeUse ?? "contributions");
    setEditingOriginal({ amount: transaction.amount, accountId: transaction.accountId ?? "", categoryId: transaction.category ?? null });
    setName(transaction.name);
    setAmount(transaction.amount ? String(transaction.amount) : "");
    setDate(transaction.date || today());
    setSuggestedCatId(null);
    setCatSearch("");
    setShowDatePicker(false);
    setShowCatPicker(false);
    setShowAccountPicker(false);
    setCategoryId(transaction.category ?? "");
    setAccountId(transaction.accountId ?? "");
    setShowAddModal(true);
  };

  const editActivityTransaction = (source: "account" | "category", transaction: Transaction, opener: HTMLButtonElement) => {
    // Safari does not focus a button by touch before the sheet captures its opener.
    opener.focus({ preventScroll: true });
    setEditingActivity({ source, transaction });
    editTransaction(transaction);
  };

  const refreshAffectedData = useCallback(async () => {
    setRefreshState("updating");
    setRefreshError(null);
    setBillsLoading(true);
    invalidateFinancialReads();
    monthlySnapshot.current = null;
    const results = await Promise.allSettled([
      refreshBudgetData(), fetchTransactions(), fetchBills(),
      ...(tab === "history" ? [fetchHistoryTransactions(historyStartMonth, historyMonth)] : []),
    ]);
    const failure = results.find(result => result.status === "rejected");
    if (failure?.status === "rejected") {
      setRefreshError(failure.reason instanceof Error ? failure.reason.message : null);
      setRefreshState("stale");
      setBillsLoading(false);
      setBillsError("Balances could not refresh. Refresh before changing bills.");
      throw new Error("Some balances or activity could not be refreshed");
    }
    setRefreshState("idle");
  }, [historyStartMonth, historyMonth, homeMonth, tab, fetchHistoryTransactions]);

  const deleteTransaction = async (id: string) => {
    const transaction = historyTransactions.find(item => item.id === id) ?? transactions.find(item => item.id === id) ??
      (editingActivity?.transaction.id === id ? editingActivity.transaction : undefined);
    if (!transaction) return false;
    setArchiveStatus("archiving");
    try {
      const response = await fetch("/api/transactions", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not archive transaction");
      setTransactions(prev => prev.filter(item => item.id !== id));
      setReflectReads(previous => previous.map(read => ({
        ...read, data: { ...read.data, transactions: read.data.transactions.filter(item => item.id !== id) },
      })));
      setArchivedTransaction(transaction);
      if (editingActivity?.source === "category" && editingActivity.transaction.id === id) setCategoryTransactionRevision(value => value + 1);
      setArchiveStatus("archived");
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      undoTimerRef.current = setTimeout(() => { setArchivedTransaction(null); setArchiveStatus("idle"); }, 10000);
      void refreshAffectedData().catch(error => showToast(error.message));
      return true;
    } catch (error) {
      setArchiveStatus("error");
      showToast(error instanceof Error ? error.message : "Could not archive transaction");
      return false;
    }
  };

  const restoreArchivedTransaction = async () => {
    const transaction = archivedTransaction;
    if (!transaction) return;
    setArchiveStatus("restoring");
    try {
      const response = await fetch("/api/transactions", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: transaction.id }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not restore transaction");
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      setArchivedTransaction(null);
      setArchiveStatus("idle");
      if (showCategoryDetails) setCategoryTransactionRevision(value => value + 1);
      await refreshAffectedData();
    } catch (error) {
      setArchiveStatus("error");
      showToast(error instanceof Error ? error.message : "Could not restore transaction");
    }
  };

  // The delete undo uses the app's one toast slot; a newer message (a failure, a save) takes the slot until it ends.
  const archiveToast: ToastMessage | null = archivedTransaction ? {
    id: -1,
    message: archiveStatus === "restoring" ? "Restoring transaction…" : archiveStatus === "error" ? "Restore failed. Transaction remains archived" : "Transaction deleted",
    tone: archiveStatus === "error" ? "error" : "neutral",
    action: { label: archiveStatus === "error" ? "Retry" : "Undo", onClick: () => { void restoreArchivedTransaction(); }, disabled: archiveStatus === "restoring" },
  } : null;

  const selectedCat = categories.find((c) => c.id === categoryId);
  const selectedAccount = accounts.find((a) => a.id === accountId) ?? null;

  const balanceByScope = useMemo(() => getBalanceByScope(accounts), [accounts]);
  const currentAdvances = useMemo(() => monthlySummary.contributionAgreements
    ? contributionLedger(accounts, debtCategories, jointDebtTransactions, monthlySummary.contributionAgreements, calendarMonth) : null,
  [accounts, debtCategories, jointDebtTransactions, monthlySummary.contributionAgreements, calendarMonth]);
  const advanceReserve = contributionMoney((currentAdvances?.outstanding.anas ?? 0) + (currentAdvances?.outstanding.salma ?? 0));
  const jointUnassigned = useMemo(() => contributionMoney(getJointAccountUnassigned(accounts) - advanceReserve), [accounts, advanceReserve]);

  // Derive which scopes have allocations for the month offered by the planner.
  const plannedScopes = useMemo((): Record<"joint" | "anas" | "salma", boolean> => {
    if (!planningFunds.length) return { joint: false, anas: false, salma: false };
    const fundedIds = new Set(planningFunds.filter((f) => !f.reverse && f.planned > 0).map((f) => f.categoryId));
    const all = [...categories, ...frozenCategories];
    return {
      joint: all.filter((c) => getCategoryScope(c, accounts) === "joint").some((c) => fundedIds.has(c.id)),
      anas:  all.filter((c) => getCategoryScope(c, accounts) === "anas").some((c) => fundedIds.has(c.id)),
      salma: all.filter((c) => getCategoryScope(c, accounts) === "salma").some((c) => fundedIds.has(c.id)),
    };
  }, [planningFunds, categories, frozenCategories, accounts]);

  const selectCategory = (cat: Category) => {
    setCategoryId(cat.id);
    setLastUsedCatId(cat.id);
    if (cat.defaultAccount) {
      const normId = (id: string) => id.replace(/-/g, "").toLowerCase();
      const acct = accounts.find((a) => normId(a.id) === normId(cat.defaultAccount!));
      if (acct) setAccountId(acct.id);
    }
    setShowCatPicker(false);
    setCatSearch("");
  };

  const openCategoryDetails = (cat: Category) => {
    setDetailsCategory(cat);
    setShowCategoryDetails(true);
  };

  const openFundCategory = (cat: Category) => {
    selectCategory(cat);
    setCategoryManageCategory(cat);
    setCategoryManageMode("fund");
  };

  const availableCategoryTypes = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const cat of categories) {
      const t = cat.type[0];
      if (t && !seen.has(t)) { seen.add(t); result.push(t); }
    }
    return result;
  }, [categories]);

  const openNewCategory = (defaultType?: string) => {
    setCategoryManageCategory(null);
    setCategoryManageDefaultType(defaultType);
    setCategoryManageMode("create");
  };

  const refreshBudgetData = (message?: string): Promise<void> => {
    if (budgetRefresh.current?.month === homeMonth) {
      const entry = budgetRefresh.current;
      // Same-turn callbacks share one refresh. A later save while a read is in
      // progress gets a trailing fresh pass, rather than accepting old balances.
      if (entry.started) entry.rerun = true;
      if (message) void entry.promise.then(() => showToast(message, 1500)).catch(() => {});
      return entry.promise;
    }
    setBudgetRefreshing(true);
    monthlySnapshot.current = null;
    invalidateFinancialReads();
    const entry = { month: homeMonth, promise: Promise.resolve(), rerun: false, started: false };
    const promise = (async () => {
      await Promise.resolve();
      entry.started = true;
      do {
        entry.rerun = false;
        const results = await Promise.allSettled([fetchCategoryCatalog(), fetchMonthlySummary(homeMonth), fetchAccounts()]);
        const failure = results.find(result => result.status === "rejected");
        if (failure?.status === "rejected") {
          setRefreshError(failure.reason instanceof Error ? failure.reason.message : null);
          setRefreshState("stale");
          throw failure.reason;
        }
        if (entry.rerun) invalidateFinancialReads();
      } while (entry.rerun);
    })();
    entry.promise = promise;
    budgetRefresh.current = entry;
    void promise.then(() => {
      if (budgetRefresh.current?.promise === promise) { budgetRefresh.current = null; setBudgetRefreshing(false); }
    }, () => {
      if (budgetRefresh.current?.promise === promise) { budgetRefresh.current = null; setBudgetRefreshing(false); }
    });
    // Existing sheet callbacks may fire-and-forget. Surface failures without an
    // unhandled rejection while still rejecting to callers that await refresh.
    void promise.catch(error => showToast(error.message));
    if (message) void promise.then(() => showToast(message, 1500)).catch(() => {});
    return promise;
  };

  const refreshAccountsData = (message?: string) => {
    void refreshBudgetData(message).catch(() => {});
  };

  const syncFromNotion = async () => {
    if (syncing) return;
    setSyncing(true);
    const started = Date.now();
    try {
      const response = await fetch("/api/sync", { method: "POST" });
      if (!response.ok) throw new Error("Could not start sync. Try again.");
      const { previousSyncedAt } = await response.json();
      while (Date.now() - started < 120000) {
        await new Promise(resolve => setTimeout(resolve, 2000));
        const statusResponse = await fetch("/api/sync", { cache: "no-store" });
        if (!statusResponse.ok) throw new Error("Could not check sync. Try again.");
        const status = await statusResponse.json();
        if (status.current && status.syncedAt && status.syncedAt !== previousSyncedAt) {
          invalidateFinancialReads();
          monthlySnapshot.current = null;
          setLoadAttempt(value => value + 1);
          return;
        }
      }
      showToast("Sync is still running. Try again shortly.", 4000);
    } catch (error) { showToast(error instanceof Error ? error.message : "Could not sync", 4000); }
    finally { setSyncing(false); }
  };

  const fetchNextMonthFunds = async () => {
    try {
      const data = await fetchApiJson<{ funds?: typeof nextMonthFunds }>(`/api/monthly-planning/funds?month=${nextCalendarMonth}`);
      setNextMonthFunds(data.funds ?? []);
      setPlanningReady(true);
    } catch (error) {
      setPlanningReady(false);
      setRefreshState("stale");
      throw error;
    }
  };

  // Rebalance only moves money between categories, so it can't fix every "Short by". Joint short because of
  // advances owed back is covered by contributions (the plan); a partner short because a savings account holds
  // more assigned than it has is fixed on that account (balance check or undoing a deposit).
  // What each partner still has to put into Joined this month: their agreed share minus what's already counted
  // (transfers to Joined, Joint bills paid from their own account, applied advances). Only once the month is agreed.
  const contributionLeft = (() => {
    const month = currentAdvances?.months.find(m => m.month === calendarMonth);
    if (!month) return [];
    const partners = budgetScope === "joint" ? (["anas", "salma"] as const) : [budgetScope] as const;
    return partners.flatMap(partner => {
      // Positive: still to put in. Negative: an advance Joint still owes back (repaid advances are settled).
      const left = Math.round(contributionLeftFor(month, partner));
      return Math.abs(left) >= 1 ? [{ partner, left }] : [];
    });
  })();

  // Savings holding less than its categories promise is its own problem, even when the owner isn't short overall
  // (their checking covers it on paper). The fix is a real transfer, so the app names it and pre-fills it.
  const savingsGap = (() => {
    if (budgetScope === "joint") return null;
    const saving = accounts.find(a => /saving/i.test(a.label) && scopeFromAccountLabel(a.label) === budgetScope && (a.readyToAssign ?? 0) < -0.5);
    if (!saving) return null;
    const gap = Math.ceil(-(saving.readyToAssign ?? 0) - 0.005);
    const source = accounts
      .filter(a => !/saving/i.test(a.label) && scopeFromAccountLabel(a.label) === budgetScope && (a.readyToAssign ?? 0) > 0.5)
      .sort((a, b) => (b.readyToAssign ?? 0) - (a.readyToAssign ?? 0))[0];
    const move = source ? Math.min(gap, Math.floor(source.readyToAssign ?? 0)) : 0;
    const onFix = source && move > 0
      ? () => { setTransferPreset({ toAccountId: saving.id, amount: move, note: "Move to savings" }); setTransferAccount(source); }
      : () => setDetailsAccount(saving);
    return { account: saving, gap, source: move > 0 ? source : undefined, onFix };
  })();

  const shortfallAction = (() => {
    if (budgetScope === "joint") return { label: "Fund Joined", onClick: () => {
      setTab("budget");
      setJointFundingOpen(true);
    } };
    const overAssignedSavings = accounts
      .filter(a => /saving/i.test(a.label) && scopeFromAccountLabel(a.label) === budgetScope && (a.readyToAssign ?? 0) < -0.005)
      .sort((a, b) => (a.readyToAssign ?? 0) - (b.readyToAssign ?? 0))[0];
    return overAssignedSavings ? { label: "Review", onClick: () => setDetailsAccount(overAssignedSavings) } : undefined;
  })();

  const openMonthlyPlan = () => {
    if (monthLoading || monthError || monthlySummary.contributionError) { showToast("Planning is paused until confirmed contributions are available.", 4000); return; }
    if (!monthStartPlannerMonth) return;
    setOpenedPlanningMonth(monthStartPlannerMonth);
    // Saving this month's first allocations updates live balances. Keep the
    // opening pool so those saved allocations are deducted only once in-sheet.
    if (monthStartPlannerMonth === calendarMonth) {
      const capacity = { ...assignBalanceByScope };
      const normalize = (id: string) => id.replace(/-/g, "").toLowerCase();
      const catalog = new Map([...categories, ...frozenCategories].map(category => [normalize(category.id), category]));
      const savedByCategory = new Map<string, number>();
      for (const fund of currentMonthFunds ?? []) if (!fund.reverse) savedByCategory.set(normalize(fund.categoryId), (savedByCategory.get(normalize(fund.categoryId)) ?? 0) + fund.planned);
      // Add back only what the saved plan actually took (planCost), so the sheet deducts it once.
      for (const [id, saved] of savedByCategory) {
        const category = catalog.get(id);
        const owner = category && getCategoryScope(category, accounts);
        if (owner) capacity[owner] += category.available == null ? saved : planCost(saved, category.available - saved);
      }
      setCurrentPlanCapacity(capacity);
    } else setCurrentPlanCapacity(null);
    setShowMonthStartPlanner(true);
  };

  const reviveCategory = async (category: Category, openFunding = true) => {
    try {
      const res = await fetch("/api/categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: category.id, snoozed: false }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not restore category");
      refreshBudgetData(`${category.name} restored`);
      if (openFunding) {
        setCategoryManageCategory({ ...category, snoozed: false });
        setCategoryManageMode("fund");
      }
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : "Could not restore category");
    }
  };

  const freezeCategory = async (category: Category) => {
    try {
      const res = await fetch("/api/categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: category.id, snoozed: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not freeze category");
      refreshBudgetData(`${category.name} frozen`);
      if (selectedCat?.id === category.id) setShowCategoryDetails(false);
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : "Could not freeze");
    }
  };

  const filteredCats = categories
    .filter((c) => (c.id === categoryId || categoryMatchesScope(c, budgetScope, accounts)))
    .filter((c) => c.name.toLowerCase().includes(catSearch.toLowerCase()))
    .sort((a, b) => {
      if (a.id === lastUsedCatId) return -1;
      if (b.id === lastUsedCatId) return 1;
      return 0;
    });

  const checkedAccounts = useMemo(() => accounts.map(account => {
    const check = balanceChecks.checks.find(check => check.accountId === accountKey(account.id));
    return { ...account, estimatedActualBalance: check?.estimatedActual, balanceCheckedAt: check?.checkedAt };
  }), [accounts, balanceChecks.checks]);
  const filteredAccounts = checkedAccounts;

  const reflectCategories = useMemo(() => [...categories, ...frozenCategories], [categories, frozenCategories]);
  const homeCategories = useMemo(() => [...categories].sort((a, b) => {
      if (a.id === lastUsedCatId) return -1;
      if (b.id === lastUsedCatId) return 1;
      return a.name.localeCompare(b.name);
    }), [categories, lastUsedCatId]);

  const getMonthlySummaryForScope = useCallback((scope: BudgetScope): MonthlySummary => {
    return scopeMonthlySummary(monthlySummary, categories, accounts, scope);
  }, [categories, accounts, monthlySummary]);

  const scopedMonthlySummary = useMemo(() => {
    return getMonthlySummaryForScope(budgetScope);
  }, [budgetScope, getMonthlySummaryForScope]);

  const earlySpending = earlyMonthly?.month === homeMonth ? earlyMonthly.summary : null;
  const categoryTotals = earlySpending ?? monthlySummary;
  const spendingSummary = useMemo(() => scopeMonthlySummary(categoryTotals, categories, accounts, budgetScope),
    [categoryTotals, categories, accounts, budgetScope]);
  const currentSummaryReady = monthlySummary.start === monthBounds(`${homeMonth}-01`).start;
  const spendingLoading = loading || (!monthError && !earlySpending && (monthLoading || !currentSummaryReady));
  const spendingError = !earlySpending && monthError;
  const rebalanceStatus = rebalanceGate({
    loading: loading || monthLoading,
    monthMatches: currentSummaryReady,
    error: monthError || !!monthlySummary.contributionError,
  });
  const openVerifiedRebalance = () => setShowRebalance(true);
  function closeRebalance() {
    setShowRebalance(false);
    if (rebalanceReturnToAdd.current) {
      rebalanceReturnToAdd.current = false;
      setAddInForm(true);
      setShowAddModal(true);
    }
  }

  const categoryAvailableByScope = useMemo<Record<BudgetScope, number>>(() => {
    if (isPastMonth(homeMonth)) return { joint: 0, anas: 0, salma: 0 };
    return getCategoryAllocatedByScope(categories, accounts);
  }, [categories, accounts, homeMonth]);

  const scopedTransactions = useMemo(
    () => transactions.filter((transaction) => transactionMatchesScope(transaction, categories, budgetScope, accounts)),
    [budgetScope, categories, transactions, accounts],
  );

  // Writing-view pills: habits from this scope's history (rules in lib/suggestions.ts), not AI.
  const typedSuggestions = useMemo(() => habitSuggestions(scopedTransactions, today()), [scopedTransactions]);
  // Rebalance pills: unpaid bills due within the week, to compare with their categories.
  const dueBills = useMemo<DueBill[]>(() => {
    if (!billsData) return [];
    try {
      return deriveOccurrences(billsData.schedules, billsData.payments, billsData.today, billsData.today.slice(0, 7))
        .filter(o => o.state === "Due" || o.state === "Overdue")
        // Part payments leave only the rest due: that's what the category still has to cover.
        .map(o => ({ name: o.name, categoryId: o.categoryId, amount: billRemaining(o), dueDate: o.dueDate, paid: o.paid }))
        .filter(o => o.amount >= 0.5);
    } catch { return []; }
  }, [billsData]);

  /**
   * What needs acting on now, per scope, for the dot on the scope picker: a bill due within a week its category
   * can't cover, or a balance check waiting for review. Contributions due are ongoing and stay in the screens' text.
   */
  const scopeAttention = useMemo(() => {
    const out: Partial<Record<BudgetScope, string>> = {};
    const add = (scope: BudgetScope | null, reason: string) => { const key = scope ?? "joint"; if (!out[key]) out[key] = reason; };
    for (const [id, short] of billShortfalls(dueBills, categories, today())) {
      const category = categories.find(c => c.id === id);
      if (category) add(getCategoryScope(category, accounts), `${short.name} bill needs ${fmt(Math.ceil(short.short - 0.005))} MAD`);
    }
    const reviewIds = new Set([...balanceChecks.checks.map(c => c.accountId), ...balanceChecks.reviewCounts.map(c => c.accountId)]);
    for (const account of accounts) if (reviewIds.has(accountKey(account.id))) add(scopeFromAccountLabel(account.label), `${account.label} balance to review`);
    return out;
  }, [dueBills, categories, accounts, balanceChecks.checks, balanceChecks.reviewCounts]);

  const scopedPendingItems = useMemo(
    () => pendingItems.filter((item) => categoryIdMatchesScope(item.categoryId, categories, budgetScope)),
    [budgetScope, categories, pendingItems],
  );

  // Who is signed in, from the Notion identity: decides whose budget "personal" means.
  const sessionPartner = useMemo((): "anas" | "salma" | null => {
    if (!sessionUser) return null;
    const identity = ((sessionUser.name || "") + " " + (sessionUser.email || "")).toLowerCase();
    if (identity.includes("salma") || identity.includes("wife")) return "salma";
    if (identity.includes("anas") || identity.includes("husband")) return "anas";
    return null;
  }, [sessionUser]);

  // The mode used to come only from a localStorage key nothing ever wrote, so every
  // device defaulted to husband. Follow the signed-in person instead, and remember it.
  useEffect(() => {
    if (!sessionPartner) return;
    const nextMode = sessionPartner === "salma" ? "wife" : "husband";
    setMode(nextMode);
    document.documentElement.dataset.mode = nextMode;
    try { localStorage.setItem("identity", nextMode); } catch { /* private mode */ }
  }, [sessionPartner]);

  // The authenticated account, not just this browser, owns the visual snapshot.
  const sessionEmail = sessionUser?.email;
  useEffect(() => {
    if (!sessionEmail) return;
    let active = true;
    void overviewOwner(sessionEmail).then(key => { if (active && key) setSavedOwner({ email: sessionEmail, key }); });
    return () => { active = false; };
  }, [sessionEmail]);
  const snapshotOwner = savedOwner?.email === sessionEmail ? savedOwner?.key : undefined;
  useEffect(() => {
    if (!snapshotOwner) return;
    try { setSavedHome({ owner: snapshotOwner, month: homeMonth, overview: readHomeOverview(localStorage, snapshotOwner, homeMonth) }); }
    catch { /* Browser storage can be unavailable. */ }
  }, [snapshotOwner, homeMonth]);
  const savedOverview = savedHome && savedHome.owner === snapshotOwner && savedHome.month === homeMonth ? savedHome.overview : null;

  // Remaining partner contributions reconcile current allocations with account cash.
  const contribStatus = useMemo(() => calculateContributionStatus({
    accounts,
    categories: [...categories, ...frozenCategories],
    transactions: contributionTransactions,
    debtTransactions: jointDebtTransactions,
    debtCategories,
    monthlySummary,
  }), [accounts, categories, frozenCategories, contributionTransactions, jointDebtTransactions, debtCategories, monthlySummary]);

  useEffect(() => {
    if (!snapshotOwner || !contribStatus || !contribStatus.agreement || secondaryLoading || monthLoading
      || monthError || loading || refreshState !== "idle" || budgetRefreshing
      || monthlySummary.start !== monthBounds(`${homeMonth}-01`).start) return;
    try { saveHomeOverview(localStorage, snapshotOwner, homeMonth, couplePlanOverview(contribStatus)); }
    catch { /* Browser storage can be unavailable. */ }
  }, [snapshotOwner, contribStatus, secondaryLoading, monthLoading, monthError, loading, refreshState, budgetRefreshing, monthlySummary.start, homeMonth]);

  const readyToAssignByScope = useMemo(() => getLeftToAssignByScope(
    accounts,
    contribStatus ? {
      anas: contributionDue(contribStatus, "anas"),
      salma: contributionDue(contribStatus, "salma"),
    } : undefined,
  ), [accounts, contribStatus]);
  const assignBalanceByScope = useMemo(() => { const balance = getAssignBalanceByScope(
    accounts,
    contribStatus ? {
      anas: contributionDue(contribStatus, "anas"),
      salma: contributionDue(contribStatus, "salma"),
    } : undefined,
  ); return { ...balance, joint: contributionMoney(balance.joint - advanceReserve) }; }, [accounts, contribStatus, advanceReserve]);
  /**
   * "X short" compares accounts, categories and contributions, which refresh separately after a save. While a
   * refresh is running, or the account and category reads disagree (one landed before the other), keep showing the
   * last figure where they agreed. A disagreement that outlasts the refresh gets up to two more reads.
   */
  const readsAgree = useMemo(() => accountsAgreeWithCategories(accounts, categories), [accounts, categories]);
  const [agreeRetries, setAgreeRetries] = useState(0);
  useEffect(() => {
    if (readsAgree) { setAgreeRetries(0); return; }
    if (loading || monthLoading || budgetRefreshing || agreeRetries >= 2) return;
    const timer = window.setTimeout(() => { setAgreeRetries(count => count + 1); void refreshBudgetData().catch(() => {}); }, 1500);
    return () => window.clearTimeout(timer);
  }, [readsAgree, loading, monthLoading, budgetRefreshing, agreeRetries]); // eslint-disable-line react-hooks/exhaustive-deps
  const shortfallSettling = loading || monthLoading || monthError || !currentSummaryReady || budgetRefreshing || refreshState === "updating" || (!readsAgree && agreeRetries < 2);
  const shortfallNow = useMemo(() => ({
    balance: assignBalanceByScope,
    parts: shortfallBreakdown(budgetScope, accounts, contribStatus ? { anas: contributionDue(contribStatus, "anas"), salma: contributionDue(contribStatus, "salma") } : undefined, budgetScope === "joint" ? advanceReserve : 0),
  }), [assignBalanceByScope, budgetScope, accounts, contribStatus, advanceReserve]);
  const settledShortfall = useSettled(shortfallNow, shortfallSettling);
  const estimateJointRebalance = useCallback((releases: number[], topUp: number) => {
    if (homeMonth !== calendarMonth || monthlySummary.start.slice(0, 7) !== homeMonth ||
        !contribStatus?.agreement || !monthlySummary.contributionAgreements || !currentAdvances ||
        !readsAgree || shortfallSettling || secondaryLoading || monthLoading || monthError) return null;
    return projectJointRebalance({
      balance: assignBalanceByScope.joint, releases, topUp, agreements: monthlySummary.contributionAgreements,
      month: homeMonth, accounts, categories: debtCategories, transactions: jointDebtTransactions, advanceReserve,
    });
  }, [homeMonth, calendarMonth, monthlySummary, contribStatus, currentAdvances, readsAgree, shortfallSettling,
    secondaryLoading, monthLoading, monthError, assignBalanceByScope.joint, accounts, debtCategories, jointDebtTransactions, advanceReserve]);
  // Record an actual contribution separately from changing the current funding agreement.
  const joinedForShortfall = accounts.find(a => !isSavingsAccount(a) && scopeFromAccountLabel(a.label) === "joint");
  const periodLabel = new Date(`${homeMonth}-01T12:00:00`).toLocaleDateString("en", { month:"long" });
  const currentJointGap = Math.max(0, -Math.round(settledShortfall?.balance.joint ?? 0));
  useEffect(() => { setJointFundingOpen(false); }, [budgetScope, homeMonth]);
  const fundingAgreement = contribStatus?.agreement;
  const fundingNeedsRefresh = !readsAgree || shortfallSettling || secondaryLoading ||
    !!monthlySummary.contributionError || refreshState !== "idle";
  const proposedJointFunding = useMemo(() => {
    const agreements = monthlySummary.contributionAgreements;
    if (!jointFundingOpen || budgetScope !== "joint" || !contribStatus || fundingNeedsRefresh ||
        homeMonth !== calendarMonth || assignBalanceByScope.joint >= 0 || !agreements) return null;
    const shares = fundingAgreement?.shares ?? {
      anas: sourceContributionShare(accounts, "anas"),
      salma: sourceContributionShare(accounts, "salma"),
    };
    const baseline = {
      anas: contributionMoney(contribStatus.anasPlan - contribStatus.anasPersonalDebt),
      salma: contributionMoney(contribStatus.salmaPlan - contribStatus.salmaPersonalDebt),
    };
    return proposeJoinedShortfallFix({
      balance: assignBalanceByScope.joint, agreement: fundingAgreement, shares, baseline,
      projectBalance: (targets, split) => {
        const draft = fundingAgreement ? { ...fundingAgreement, targets } : {
          month: homeMonth, original: targets, targets, shares: split, confirmedAt: "", updatedAt: "", version: "",
        };
        const projected = contributionLedger(accounts, debtCategories, jointDebtTransactions,
          [...agreements.filter(entry => entry.month !== homeMonth), draft], homeMonth);
        const credited = projected.months.find(entry => entry.month === homeMonth)?.contributed;
        if (!credited) return null;
        const due = {
          anas: Math.max(0, contributionMoney(targets.anas - credited.anas)) + contribStatus.anasPersonalDebt,
          salma: Math.max(0, contributionMoney(targets.salma - credited.salma)) + contribStatus.salmaPersonalDebt,
        };
        return contributionMoney(getAssignBalanceByScope(accounts, due).joint -
          projected.outstanding.anas - projected.outstanding.salma);
      },
    });
  }, [accounts, assignBalanceByScope.joint, budgetScope, calendarMonth, contribStatus, debtCategories, fundingAgreement,
    fundingNeedsRefresh, homeMonth, jointFundingOpen, jointDebtTransactions, monthlySummary.contributionAgreements]);
  const jointFunding = proposedJointFunding ? {
    ...proposedJointFunding, onSaved: () => { void refreshBudgetData("Agreed contributions updated").catch(() => {}); },
  } : undefined;
  const recordContribution = (partner: "anas" | "salma", due: number) => {
    const payer = accounts.find(a => !isSavingsAccount(a) && scopeFromAccountLabel(a.label) === partner);
    if (!payer || !joinedForShortfall) { showToast("The source or Joined account is missing."); return; }
    resumeContribution.current = partner;
    setShowContributions(false);
    setTransferPreset({
      toAccountId:joinedForShortfall.id, amount:0, note:`Joint contribution for ${homeMonth}`,
      context:{title:`Record ${periodLabel} contribution`,detail:`${fmt(Math.round(due))} MAD is still due. Enter the amount actually transferred.`}
    });
    setTransferAccount(payer);
  };
  const shortfallFixes: import("./components/ShortfallBreakdown").ShortfallFix[] =
    budgetScope !== "joint" && shortfallAction?.label === "Review"
      ? [{ label: "Review savings account", onClick: shortfallAction.onClick }]
      : [];

  // Accounts as the UI shows them: personal "ready to assign" keeps back the Joint due.
  const displayAccounts = useMemo(() => withAssignable(
    accounts,
    contribStatus ? {
      anas: contributionDue(contribStatus, "anas"),
      salma: contributionDue(contribStatus, "salma"),
    } : undefined,
  ), [accounts, contribStatus]);
  // Use the same loaded account catalog as Settings → Accounts. Only a
  // recognized household sign-in can get a personal Home shortcut.
  const ownHubby = (sessionPartner ?? (mode === "husband" ? "anas" : "salma")) === "anas";
  const homeAccountScope = homeAccountScopeFor(budgetScope, homeAccountViewer(sessionUser));
  const cashAccountsIn = (scope: "joint" | "anas") => displayAccounts.filter(account => scopeFromAccountLabel(account.label) === scope && !isSavingsAccount(account));
  const homeAccounts = homeAccountsFor(displayAccounts, homeAccountScope);
  const detailsScope = detailsAccount ? scopeFromAccountLabel(detailsAccount.label) : null;
  const homeDetailAccounts = tab === "home" && !showManageScreen && !startBalanceCheck
    && detailsScope === homeAccountScope && homeAccounts.some(account => account.id === detailsAccount?.id)
    ? homeAccounts : undefined;
  const fundingInputsReady = currentSummaryReady && !monthLoading && !monthError && !budgetRefreshing && refreshState === "idle";
  const fundChoices = fundingInputsReady && detailsAccount && homeMonth === calendarMonth
    && (detailsScope === "joint" || (detailsScope === "anas" && ownHubby))
    && cashAccountsIn(detailsScope).some(account => account.id === detailsAccount.id)
    ? categories.filter(category => !category.archived && !category.snoozed && !isSavingsCategory(category)
      && category.defaultAccount && accountKey(category.defaultAccount) === accountKey(detailsAccount.id)
      && getCategoryScope(category, accounts) === detailsScope)
    : [];
  const contributionRemainingByScope = useMemo((): Record<BudgetScope, number> => ({
    joint: 0,
    anas: contribStatus ? contributionDue(contribStatus, "anas") : 0,
    salma: contribStatus ? contributionDue(contribStatus, "salma") : 0,
  }), [contribStatus]);

  const homePlanning = useMemo(() => {
    if (monthStartPlannerMonth === calendarMonth) return { left: assignBalanceByScope, jointNeedsContributions: false };
    const totals: PlanAmounts = { joint: 0, anas: 0, salma: 0 };
    const normalize = (id: string) => id.replace(/-/g, "").toLowerCase();
    const catalog = new Map([...categories, ...frozenCategories].map((c) => [normalize(c.id), c]));
    for (const fund of planningFunds) {
      if (fund.reverse || !fund.categoryId) continue;
      const cat = catalog.get(normalize(fund.categoryId));
      const owner = cat && getCategoryScope(cat, accounts);
      if (owner) totals[owner] += fund.planned;
    }
    const { left } = calculateMonthPlanCapacity(
      { joint: jointUnassigned, anas: assignBalanceByScope.anas, salma: assignBalanceByScope.salma },
      totals, getPlanningSplit(accounts),
    );
    const jointCashLeft = contributionMoney(Math.max(0, jointUnassigned - totals.joint));
    return { left, jointNeedsContributions: Math.floor(left.joint) > jointCashLeft };
  }, [planningFunds, categories, frozenCategories, accounts, jointUnassigned, assignBalanceByScope, monthStartPlannerMonth, calendarMonth]);

  const selectedDateLabel =
    date === today() ? "Today" :
    date === shiftDate(today(), -1) ? "Yesterday" :
    date === shiftDate(today(), 1) ? "Tomorrow" :
    fmtDate(date);

  const incomeSign = transactionType === "Income" ? -1 : 1;
  const amountAfterBalance = displayedBalance !== null && amount && evalExpr(amount) > 0
    ? editingOriginal
      // Income moves the balance the other way: same preview with negated amounts.
      ? expenseBalancePreview({ currentAccountId: accountId, currentBalance: displayedBalance, originalAccountId: editingOriginal.accountId, originalAmount: incomeSign * editingOriginal.amount, editedAmount: incomeSign * evalExpr(amount) })
      : transactionType === "Income"
        ? displayedBalance + evalExpr(amount)
        : displayedBalance - evalExpr(amount)
    : null;

  const selectedBalanceCheck = balanceChecks.checks.find(check => check.accountId === accountKey(accountId));

  const suggestCategory = (query: string) => {
    setSuggestedCatId(suggestFromHistory(query, categories));
  };

  const submit = async (repeat: "None" | "Monthly" | "Yearly" = "None") => {
    if (transactionSaveBusy.current || !amount || !name || !accountId || (transactionType === "Expense" && !categoryId)) return;
    if (recurringBillId && (repeat === "None" || transactionType !== "Expense" || editingTransactionId)) { setErrorMsg("Finish the saved recurring bill from Bills, or retry with its original repeat interval."); setStatus("error"); return; }
    transactionSaveBusy.current = true;
    setStatus("saving");
    setErrorMsg("");
    const isEditing = Boolean(editingTransactionId);
    try {
      const payload = { name, amount: evalExpr(amount), accountId, categoryId, date, ...(transactionType === "Income" ? { incomeUse: isJointIncomeAccount(selectedAccount?.label ?? "") ? incomeUse : "contributions" } : {}), ...(!isEditing && transactionType === "Expense" ? { repeat, ...(recurringBillId ? { billId: recurringBillId } : {}) } : {}), ...(saveAsAdvance ? { advance: true } : overspending ? { overspend: true } : {}) };
      const endpoint = isEditing ? "/api/transactions" : transactionType === "Income" ? "/api/monthly-income" : "/api/expense";
      const res = await fetch(endpoint, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isEditing ? { id: editingTransactionId, ...payload } : payload),
      });
      const data = await res.json();
      if (!res.ok) { if (data.billId) { setRecurringBillId(data.billId); void refreshAffectedData().catch(() => {}); } throw new Error(data.error || "Failed"); }

      setRecurringBillId(null);
      setStatus("success");
      showToast(isEditing ? "Transaction updated" : "Saved", 1500);
      setSavedWink(value => value + 1);

      if (transactionType === "Expense") {
        const newEntry = { description: name.trim(), categoryId };
        setCorpus((prev) => {
          const updated = [...prev, newEntry].slice(-100);
          localStorage.setItem("expenseCorpus", JSON.stringify(updated));
          return updated;
        });
      }

      const expAmt = evalExpr(amount);
      if (!isEditing && displayedBalance !== null) animateBalance(displayedBalance, displayedBalance + (transactionType === "Income" ? expAmt : -expAmt));
      void refreshAffectedData().catch(error => showToast(error.message));
      // Re-fetch categories after a short delay — Notion computed properties (formulas/rollups)
      // may not reflect the new transaction immediately.
      setTimeout(() => {
        void refreshBudgetData().catch(() => {});
        // A zakat payment clears the Home reminder as soon as Notion lists it, not at the next daily check.
        if (name.toLowerCase().includes("zakat")) void refreshZakatAfterPayment();
      }, 1500);

      if (!isEditing) {
        try { localStorage.removeItem(`expenseDraft:v1:${mode}`); } catch {}
        setDraftOffer(null);
      }

      setAmount("");
      setName("");
      setEditingTransactionId(null);
      setEditingOriginal(null);
      setSuggestedCatId(null);
      setDate(today());
      if (isEditing) {
        if (editingActivity?.source === "category") setCategoryTransactionRevision(value => value + 1);
        setEditingActivity(null);
        setShowAddModal(false);
        setStatus("idle");
        setTransactionType("Expense");
        setIncomeUse("contributions");
      } else {
        setTimeout(() => setStatus("idle"), 2000);
      }
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Failed");
      setStatus("error");
      setTimeout(() => setStatus("idle"), 3000);
    } finally { transactionSaveBusy.current = false; }
  };

  const retryHistory = () => {
    const urls = historyReadUrls(historyStartMonth, historyMonth);
    monthlySnapshot.current = null;
    restartFinancialReads(url => url === urls.transactions);
    void fetchHistoryTransactions(historyStartMonth, historyMonth).catch(() => {});
  };
  const retryLoading = () => {
    if (tab === "history" && !loading) { retryHistory(); return; }
    restartFinancialReads();
    setLoadAttempt(value => value + 1);
  };

  // Not yet mounted: server and first client render must match — show a neutral shell
  if (!mounted || loading) return <AppLoadingSkeleton scope={budgetScope} />;

  if (loadError) {
    return <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, background: "var(--bg)" }}><section role="alert" style={{ maxWidth: 420, padding: 24, borderRadius: "var(--radius-card)", background: "var(--surface)", boxShadow: "var(--elevation-card)" }}><h1 style={{ fontSize: 20 }}>Could not load your finances</h1><p style={{ margin: "8px 0 16px", color: "var(--text2)" }}>Balances unchanged. Check your connection and retry.</p><Button variant="primary" size="regular" onClick={() => setLoadAttempt(value => value + 1)}>Retry</Button></section></main>;
  }

  const parsedAmount = amount ? evalExpr(amount) : 0;
  const actualAfterSpending = transactionType === "Expense" && !editingOriginal && parsedAmount > 0
    ? checkedFundsAfter(selectedBalanceCheck, parsedAmount) : null;
  const isEditingTransaction = Boolean(editingTransactionId);
  const budgetGate = transactionType === "Expense" && selectedCat
    ? expenseBudgetGate({
      available: selectedCat.available,
      amount: parsedAmount,
      originalAmount: isEditingTransaction && editingOriginal?.categoryId === selectedCat.id ? editingOriginal.amount : 0,
    })
    : { unfunded: false, overBudget: false, shortfall: 0 };
  const categoryUnfunded = budgetGate.unfunded;
  const categoryOverBudget = budgetGate.overBudget;
  const billReservations = billsData && !billsLoading && !billsError
    ? earmarkedByCategory(deriveOccurrences(billsData.schedules, billsData.payments, billsData.today, billsData.today.slice(0, 7)), monthBounds(`${billsData.today.slice(0, 7)}-01`).end)
    : null;
  const reservedForCategory = selectedCat ? billReservations?.[normalizedId(selectedCat.id)] ?? 0 : 0;
  const originalInCategory = isEditingTransaction && editingOriginal?.categoryId === selectedCat?.id ? editingOriginal!.amount : 0;
  const billShortfall = transactionType === "Expense" && selectedCat?.available != null && reservedForCategory > 0
    ? Math.max(0, reservedForCategory - (selectedCat.available + originalInCategory - parsedAmount)) : 0;
  // A personal account paying a joint category is an advance: Joint owes it back, so an empty category
  // doesn't block it. The category goes below zero until Joint covers it (design.md, "Advances").
  const payerScope = selectedAccount && !/saving/i.test(selectedAccount.label) ? scopeFromAccountLabel(selectedAccount.label) : null;
  const advanceEligible = transactionType === "Expense" && !!selectedCat && !isSavingsCategory(selectedCat)
    && getCategoryScope(selectedCat, accounts) === "joint" && (payerScope === "anas" || payerScope === "salma");
  // Spending that doesn't fit is still real: it saves once confirmed and the category goes below zero (design.md, "Overspending").
  const overspending = categoryUnfunded || categoryOverBudget;
  const saveAsAdvance = advanceEligible && overspending;
  const belowZero = overspending ? Math.max(0, parsedAmount - originalInCategory - (selectedCat?.available ?? 0)) : 0;
  const canSubmit = Boolean(amount && parsedAmount > 0 && name.trim() && accountId && (transactionType === "Income" || categoryId) && status === "idle");
  const suggestedCategory = suggestedCatId ? categories.find((c) => c.id === suggestedCatId) : undefined;

  return (
    <AppShell
      scopeAttention={scopeAttention}
      tab={tab}
      onTabChange={(t) => { setTab(t); setShowManageScreen(false); }}
      onOpenAdd={() => {
        setEditingTransactionId(null);
        setTransactionType("Expense");
        setIncomeUse("contributions");
        setAddInForm(false);
        setShowAddModal(true);
      }}
      onOpenManage={() => setShowManageScreen(true)}
      manageOpen={showManageScreen}
      onCloseManage={() => { setShowManageScreen(false); setDetailsAccount(null); setStartBalanceCheck(false); }}
      onRecordZakat={(draft) => {
        setEditingTransactionId(null);
        setTransactionType("Expense");
        setName("Zakat");
        setAmount(String(draft.amount));
        setDate(today());
        // Switch to the view that owns the category, or the form swaps it for the first category in the current view.
        const category = categories.find(c => c.id === draft.categoryId);
        const scope = category && getCategoryScope(category, accounts);
        if (scope) setBudgetScope(scope);
        setCategoryId(draft.categoryId);
        setAccountId(draft.accountId);
        setAddInForm(true);
        setShowAddModal(true);
      }}
      budgetScope={budgetScope}
      onBudgetScopeChange={setBudgetScope}
      personalScope={mode === "wife" ? "salma" : "anas"}
      onBudgetSearch={() => window.dispatchEvent(new Event("open-budget-search"))}
      onReflectSearch={() => window.dispatchEvent(new Event("open-reflect-search"))}
      onBudgetRebalance={openVerifiedRebalance}
      theme={theme}
      onSelectTheme={selectTheme}
      toast={microToast ?? archiveToast}
      syncTimestamp={syncTimestamp}
      syncing={syncing}
      onSync={() => { void syncFromNotion(); }}
      showAddButton={!showManageScreen}
    >
      {/* A background refresh after a save shows nothing (amounts hold their last value); only a failed refresh says so. */}
      {tab !== "home" && refreshState === "stale" && (
        <div role="status" aria-live="polite" style={refreshStatusStyle}>
          <span>{refreshError ?? "Could not refresh"}</span> <Button variant="quiet" size="compact" onClick={() => setLoadAttempt(value => value + 1)}>Retry</Button>
        </div>
      )}
      {showManageScreen && (
        <ManageScreen
          accounts={displayAccounts}
          budgetScope={budgetScope}
          onClose={() => { setShowManageScreen(false); if (accountsWide) { setDetailsAccount(null); setStartBalanceCheck(false); } }}
          onOpenDetails={setDetailsAccount}
          wide={accountsWide}
          lockBackground
          selectedId={detailsAccount?.id ?? null}
          onDetailPane={setAccountsPane}
        />
      )}

      <DeferredMount active={showMonthStartPlanner}>      <MonthPlanSheet
        advanceReserve={advanceReserve}
        advances={currentAdvances}
        contributionsReady={!monthLoading && !monthError && !monthlySummary.contributionError}
        open={showMonthStartPlanner}
        onClose={() => setShowMonthStartPlanner(false)}
        // Over-assignment is money already committed, not this plan: it's fixed on the account that holds
        // more assigned than it has (a balance check, or undoing a savings deposit), so open that account.
        onOpenContributions={partner => { setShowMonthStartPlanner(false); openContributions(partner); }}
        onOpenOverAssigned={partner => {
          const account = accounts
            .filter(a => scopeFromAccountLabel(a.label) === partner && (a.readyToAssign ?? 0) < 0)
            .sort((a, b) => (a.readyToAssign ?? 0) - (b.readyToAssign ?? 0))[0];
          if (!account) return false;
          setShowMonthStartPlanner(false);
          setDetailsAccount(account);
          return true;
        }}
        onSaved={() => {
          refreshBudgetData();
          void fetchNextMonthFunds().catch(() => {});
        }}
        onDraftSaved={() => showToast("Plan draft saved on this browser", 2400)}
        onCategoriesChanged={() => {
          void fetchCategoryCatalog().catch(error => showToast(error.message));
        }}
        planningMonth={openedPlanningMonth ?? monthStartPlannerMonth ?? calendarMonth}
        scope={budgetScope}
        personalScope={mode === "wife" ? "salma" : "anas"}
        categories={categories.filter((c) => !c.snoozed && !c.archived)}
        frozenCategories={frozenCategories}
        accounts={accounts}
        planningCapacity={currentPlanCapacity ?? { joint: jointUnassigned, anas: assignBalanceByScope.anas, salma: assignBalanceByScope.salma }}
      /></DeferredMount>

      {visitedTabs.has("home") && (<KeptScreen active={tab === "home"}>
        <HomeScreen
          personalScope={mode === "wife" ? "salma" : "anas"}
          accountCard={homeAccountScope && homeAccounts.length > 0 ? <div className="home-account-layout"><ul key={homeAccountScope} className="home-account-stack" role="list" aria-label="Accounts"
            data-swipe={homeAccounts.length > 1 || undefined}
            data-two-account-tiles={canShowHomeAccountTiles(homeAccounts) || undefined}
            onFocus={event => {
              if (homeAccounts.length < 2 || !event.target.matches(":focus-visible")) return;
              const rail = event.currentTarget;
              const card = event.target.getBoundingClientRect();
              const viewport = rail.getBoundingClientRect();
              const end = viewport.right - parseFloat(getComputedStyle(rail).paddingRight);
              const shift = card.left < viewport.left ? card.left - viewport.left
                : card.right > end ? card.right - end : 0;
              if (shift) rail.scrollTo({ left: rail.scrollLeft + shift, behavior: "auto" });
            }}>
            {homeAccounts.map(account => <li key={account.id}>
              <AccountItem home
                label={homeAccountLabel(account, homeAccountScope, homeAccounts.length > 1)}
                type={account.type} balance={account.balance}
                onOpen={() => { setStartBalanceCheck(false); setDetailsAccount(account); }} />
            </li>)}
          </ul></div> : undefined}
          savedWink={savedWink}
          moneyMoved={moneyMoved}
          savedOverview={savedOverview}
          refreshStale={refreshState === "stale" || monthError ? { onRetry: retryLoading } : null}
          contributions={!monthLoading && !monthError && (monthlySummary.contributionError ? <p role="note" style={{ color: "var(--muted)", fontSize: 13 }}>Confirmed contributions unavailable</p> : null)}
          savingsGap={savingsGap ?? undefined}
          contributionLeft={contributionLeft}
          onOpenContributions={openContributions}
          balanceReviews={balanceChecksToReview(balanceChecks.checks, balanceChecks.reviewCounts, accounts, budgetScope)}
          onReviewBalance={account => { setStartBalanceCheck(true); setDetailsAccount(account); }}
          balanceChecks={<PendingBalanceChecks onRetry={() => void balanceChecks.refresh()} error={balanceChecks.error} paused={balanceChecks.paused} loading={balanceChecks.loading} />}
          billsSection={<BillsSection data={billsData} loading={billsLoading && !billsData} refreshing={billsLoading || refreshState !== "idle"} pendingRead={billsLoading} error={billsError} categories={[...categories, ...frozenCategories]} accounts={checkedAccounts} scope={budgetScope} onRetry={() => { void refreshAffectedData().catch(error => showToast(error.message)); }} onChanged={refreshAffectedData} />}
          monthlyLoading={!monthError && (!currentSummaryReady || (budgetScope === "joint" && monthLoading))}
          summaryReadOnly={monthLoading || monthError || budgetRefreshing || refreshState !== "idle"}
          monthlyError={monthError}
          spendingSummary={spendingSummary}
          spendingLoading={spendingLoading && !currentSummaryReady}
          spendingError={spendingError}
          secondaryLoading={secondaryLoading}
          planningReady={!monthlySummary.contributionError && currentMonthFunds !== null && (monthStartPlannerMonth === calendarMonth || planningReady)}
          planningMonth={monthStartPlannerMonth ?? undefined}
          categories={homeCategories}
          onOpenPlan={openMonthlyPlan}
          jointShortfallAmount={budgetScope === "joint" && homeMonth === calendarMonth && readsAgree && !shortfallSettling && refreshState !== "stale" && currentJointGap > 0 ? currentJointGap : undefined}
          onOpenReceipt={monthLoading || monthError || !currentSummaryReady ? undefined : () => setShowPlanReceipt(true)}
          contribStatus={contribStatus}
          monthlySummary={scopedMonthlySummary}
          categoryAvailableByScope={categoryAvailableByScope}
          balanceByScope={balanceByScope}
          readyToAssignByScope={readyToAssignByScope}
          budgetScope={budgetScope}
          homeMonth={homeMonth}
          onHomeMonthChange={setHomeMonth}
          plannedScopes={plannedScopes}
          planningRemaining={homePlanning.left}
          jointPlanNeedsContributions={homePlanning.jointNeedsContributions}
          transactions={scopedTransactions}
          budgetTransactions={budgetTransactions}
          pendingItems={scopedPendingItems}
          onOpenHistory={() => { setReflectView("activity"); setTab("history"); }}
          onClickTransaction={editTransaction}
          jointUnassigned={jointUnassigned}
          onOpenAssign={openVerifiedRebalance}
          onOpenJointFunding={shortfallAction?.onClick}
        />
      </KeptScreen>)}


      {visitedTabs.has("budget") && (<KeptScreen active={tab === "budget"}>
        <CategoriesScreen
          dueBills={dueBills}
          categories={categories}
          frozenCategories={frozenCategories}
          accounts={accounts}
          readyToAssignByScope={readyToAssignByScope}
          jointUnassigned={jointUnassigned}
          assignBalanceByScope={settledShortfall?.balance}
          shortfallParts={settledShortfall?.parts}
          shortfallFixes={shortfallFixes}
          jointFundingOpen={jointFundingOpen}
          onJointFundingChange={setJointFundingOpen}
          jointFunding={jointFunding}
          jointFundingNeedsRefresh={fundingNeedsRefresh}
          allocationGap={jointFundingOpen && budgetScope === "joint" && homeMonth === calendarMonth &&
            !fundingNeedsRefresh && assignBalanceByScope.joint < 0 ? -assignBalanceByScope.joint : undefined}
          onAllocationSaved={() => { void refreshBudgetData("Allocation updated").catch(() => {}); }}
          onRefreshJointFunding={() => { void refreshBudgetData().catch(() => {}); }}
          contributionRemainingByScope={contributionRemainingByScope}
          monthlySummary={categoryTotals}
          budgetTransactions={budgetTransactions}
          homeMonth={homeMonth}
          onHomeMonthChange={(month) => {
            if (month === homeMonth) return;
            monthRequest.current += 1;
            shownMonth.current = null;
            setMonthLoading(true);
            setMonthError(false);
            setHomeMonth(month);
          }}
          monthError={spendingError}
          contributionLoading={monthLoading || !currentSummaryReady && !monthError}
          currentJarLedgerReady={!loading && !loadError}
          canShowCurrentRows={!loading && !loadError && !budgetRefreshing && refreshState === "idle"}
          contributionFailed={monthError || !!monthlySummary.contributionError}
          onRetryMonth={() => { void fetchMonthlySummary(homeMonth).catch(() => {}); }}
          contribStatus={contribStatus}
          budgetScope={budgetScope}
          onOpenCategoryDetails={openCategoryDetails}
          onOpenRebalance={openVerifiedRebalance}
          shortfallAction={shortfallAction}
          savingsGap={savingsGap ?? undefined}
          onReviveCategory={reviveCategory}
          onMoveContribution={() => {
            const sourceNeedle = budgetScope === "anas" ? "hubb" : "wife";
            const source = accounts.find(account => !isSavingsAccount(account) && account.label.toLowerCase().includes(sourceNeedle));
            const destination = accounts.find(account => account.label.toLowerCase().includes("joined") || account.label.toLowerCase().includes("joint"));
            if (!source || !destination) {
              showToast("Personal or Joined account is missing");
              return;
            }
            setTransferPreset({
              toAccountId: destination.id,
              amount: contributionRemainingByScope[budgetScope],
              note: `Joint contribution for ${homeMonth}`,
            });
            setTransferAccount(source);
          }}
          onOpenNewCategory={openNewCategory}
          planMonth={monthStartPlannerMonth ?? undefined}
          onOpenPlan={openMonthlyPlan}
          // A refresh after a save keeps the rows on screen; placeholders only when there's nothing to show yet.
          loading={spendingLoading || ((budgetRefreshing || refreshState === "updating") && categories.length === 0)}
        />
      </KeptScreen>)}

      {visitedTabs.has("history") && (<KeptScreen active={tab === "history"}>
        <Suspense fallback={<ScreenLoadingSkeleton view={reflectView} />}>
        <ReflectScreen
          transactions={historyTransactions}
          monthlySummary={historySummary}
          categories={reflectCategories}
          accounts={accounts}
          budgetScope={budgetScope}
          period={{ start: historyStartMonth, end: historyMonth }}
          onPeriodChange={period => { setHistoryStartMonth(period.start); setHistoryMonth(period.end); }}
          view={reflectView}
          onViewChange={setReflectView}
          error={cachedReflect ? null : historyError}
          refreshFailed={!!cachedReflect && !!historyError}
          onRetryComparison={comparisonFailed === reflectKey && !historyError && !cachedReflect?.summary ? () => {
            setPlanComparison(null);
            setComparisonAttempt(value => value + 1);
          } : undefined}
          onRetry={retryHistory}
          transactionsLoading={historyLoading}
          onAddExpense={() => {
            setEditingTransactionId(null);
            setTransactionType("Expense");
            setAddInForm(false);
            setShowAddModal(true);
          }}
          onClickTransaction={historyWritable ? editTransaction : undefined}
          onDeleteTransaction={historyWritable ? deleteTransaction : undefined}
          onLogAgain={historyWritable ? transaction => {
            setEditingTransactionId(null);
            setTransactionType(transaction.type === "Income" ? "Income" : "Expense");
            setAddInForm(false);
            setSeedLine({ source: `${transaction.name.trim().toLowerCase()} ${transaction.type === "Income" ? "+" : ""}${Math.round(Math.abs(transaction.amount) * 100) / 100}`, id: Date.now() });
            setShowAddModal(true);
          } : undefined}
        />
        </Suspense>
      </KeptScreen>)}

      <DeferredMount active={showAddModal}>      <AddTransactionSheet
        open={showAddModal}
        mode={mode}
        repeat={recurringRepeat}
        onRepeatChange={setRecurringRepeat}
        typedDraftKey={`typedDraft:v2:${mode}:${budgetScope}`}
        typedCategories={categories.filter(c => !isSavingsCategory(c) && !c.archived)}
        typedHistory={corpus}
        typedTypeHistory={typedTypeHistory}
        typedSuggestions={typedSuggestions}
        onSaveTyped={async (transaction) => {
          const response = await fetch(transaction.type === "Income" ? "/api/monthly-income" : "/api/expense", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(transaction),
          });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "Could not save transaction.");
          if (transaction.type === "Expense") setCorpus(previous => {
            const next = [...previous, { description: transaction.name, categoryId: transaction.categoryId }].slice(-100);
            try { localStorage.setItem("expenseCorpus", JSON.stringify(next)); } catch {}
            return next;
          });
        }}
        onTypedComplete={(count) => {
          showToast(`${count} ${count === 1 ? "transaction" : "transactions"} saved`, 2000);
          setSavedWink(value => value + 1);
          void refreshAffectedData().catch(error => showToast(error.message));
          setTimeout(() => { void refreshBudgetData().catch(() => {}); }, 1500);
        }}
        amount={amount}
        name={name}
        date={date}
        catSearch={catSearch}
        showDatePicker={showDatePicker}
        showCatPicker={showCatPicker}
        showAccountPicker={showAccountPicker}
        status={status}
        errorMsg={errorMsg}

        selectedDateLabel={selectedDateLabel}
        selectedCat={selectedCat}
        suggestedCategory={suggestedCategory}
        selectedAccount={selectedAccount}
        filteredCats={filteredCats}
        filteredAccounts={filteredAccounts}
        recentTransactions={scopedTransactions.filter((transaction) => (transactionType === "Income" ? transaction.type === "Income" : (!transaction.type || transaction.type === "Expense")) && transaction.id !== editingTransactionId).slice(0, 3)}
        lastUsedCatId={lastUsedCatId}
        displayedBalance={displayedBalance}
        amountAfterBalance={amountAfterBalance}
        actualAfterSpending={actualAfterSpending}
        balanceCheckUnavailable={!!balanceChecks.error || balanceChecks.reviewCounts.some(count => count.accountId === accountKey(accountId))}
        balanceCheckPaused={balanceChecks.paused}
        balanceCheckedAt={selectedBalanceCheck?.checkedAt}
        parsedAmount={parsedAmount}
        categoryUnfunded={categoryUnfunded}
        categoryOverBudget={categoryOverBudget}
        categoryShortfall={budgetGate.shortfall}
        advanceBelowZero={saveAsAdvance ? belowZero : undefined}
        overspendBelowZero={overspending && !saveAsAdvance ? belowZero : undefined}
        billShortfall={billShortfall}
        billsUnavailable={Boolean(billsError)}
        canSubmit={canSubmit}
        allCategories={categories.filter(c => !isSavingsCategory(c))}
        modeVariant={editingTransactionId ? "edit" : "create"}
        layered={editingActivity !== null}
        incomeUse={incomeUse}
        onIncomeUseChange={setIncomeUse}
        transactionType={transactionType}
        onTransactionTypeChange={(type) => {
          setTransactionType(type);
          setSuggestedCatId(null);
          setShowCatPicker(false);
          setStatus("idle");
          setErrorMsg("");
        }}
        onOpenRebalance={() => {
          rebalanceReturnToAdd.current = true;
          setShowAddModal(false);
          setShowRebalance(true);
        }}
        onQuickFund={async (sourceCategoryId, amount) => {
          try {
            const res = await fetch("/api/transfer", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                fromCategoryId: sourceCategoryId,
                toCategoryId: categoryId,
                amount,
                date: today(),
                note: "Quick fund",
              }),
            });
            if (!res.ok) {
              const d = await res.json();
              throw new Error(d.error ?? "Transfer failed");
            }
            // Wait for Notion computed properties to propagate before re-fetching
            await new Promise<void>(resolve => setTimeout(resolve, 1500));
            await fetchCategories();
            fetchMonthlySummary(homeMonth);
          } catch (e: unknown) {
            showToast(e instanceof Error ? e.message : "Transfer failed");
            throw e;
          }
        }}
        onClose={() => {
          if (recurringBillId) showToast("Recurring bill saved. Finish its payment from Bills.", 3000);
          setRecurringBillId(null);
          if (editingTransactionId) {
            setAmount("");
            setName("");
            setSuggestedCatId(null);
            setDate(today());
            setTransactionType("Expense");
            setIncomeUse("contributions");
          }
          setShowAddModal(false);
          setEditingTransactionId(null);
          setEditingOriginal(null);
          setEditingActivity(null);
          setStatus("idle");
        }}
        onAmountChange={(value) => {
          const cleaned = value.replace(/[^0-9.+\-*/\s]/g, "");
          setAmount(cleaned);
        }}
        onNameChange={(value) => {
          setName(value);
          if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current);
          suggestTimerRef.current = setTimeout(() => suggestCategory(value.trim()), 200);
        }}
        onToggleDatePicker={() => {
          setShowDatePicker((v) => !v);
          setShowCatPicker(false);
          setShowAccountPicker(false);
        }}
        onToggleCatPicker={() => {
          setShowCatPicker((v) => !v);
          setShowDatePicker(false);
          setShowAccountPicker(false);
        }}
        onCloseCatPicker={() => setShowCatPicker(false)}
        onToggleAccountPicker={() => {
          setShowAccountPicker((v) => !v);
          setShowDatePicker(false);
          setShowCatPicker(false);
        }}
        onCloseAccountPicker={() => setShowAccountPicker(false)}
        onCloseDatePicker={() => setShowDatePicker(false)}
        onSelectDate={(value) => {
          setDate(value);
          setShowDatePicker(false);
        }}
        onSelectCategory={selectCategory}
        startInForm={addInForm}
        seedLine={seedLine}
        onUseRecent={(transaction) => {
          // Prefill from a recent one; the date stays today so it saves as a new entry.
          setAmount(String(Math.abs(transaction.amount)));
          setName(transaction.name);
          setSuggestedCatId(null);
          const recentCategory = transaction.category ? categories.find(category => category.id === transaction.category) : undefined;
          if (recentCategory) selectCategory(recentCategory);
          if (transaction.accountId) setAccountId(transaction.accountId);
          setShowCatPicker(false);
          setShowAccountPicker(false);
          setShowDatePicker(false);
          setStatus("idle");
          setErrorMsg("");
        }}
        onSelectAccount={(id) => {
          setAccountId(id);
          setShowAccountPicker(false);
        }}
        onCatSearchChange={setCatSearch}
        onSubmit={submit}
        onDelete={editingTransactionId ? () => deleteTransaction(editingTransactionId) : undefined}
        dateRef={dateRef}
        catRef={catRef}
        accountRef={accountRef}
      /></DeferredMount>

      <DeferredMount active={detailsTransaction !== null}>      <TransactionDetailsSheet
        transaction={detailsTransaction}
        accounts={accounts}
        categories={categories}
        onClose={() => setDetailsTransaction(null)}
        onUndone={() => { setDetailsTransaction(null); showToast(detailsTransaction?.savingsFundingOperation ? "Savings deposit undone" : "Transfer deleted"); void refreshAffectedData().catch(error => showToast(error.message)); }}
      /></DeferredMount>

      <DeferredMount active={showCategoryDetails}>      <CategoryDetailsSheet
        open={showCategoryDetails}
        category={detailsCategory}
        month={homeMonth}
        accounts={displayAccounts}
        onClose={() => setShowCategoryDetails(false)}
        onOpenAdd={() => {
          if (detailsCategory) selectCategory(detailsCategory);
          setEditingTransactionId(null);
          setTransactionType("Expense");
          setIncomeUse("contributions");
          setShowCategoryDetails(false);
          setAddInForm(true);
          setShowAddModal(true);
        }}
        onEdit={() => {
          setCategoryManageCategory(detailsCategory);
          setCategoryManageMode("edit");
          setShowCategoryDetails(false);
        }}
        onOpenFund={() => {
          if (detailsCategory) openFundCategory(detailsCategory);
        }}
        onTakeOut={detailsCategory && isSavingsCategory(detailsCategory) ? () => setWithdrawCategory(detailsCategory) : undefined}
        onFreeze={detailsCategory && !detailsCategory.snoozed ? () => freezeCategory(detailsCategory) : undefined}
        onUnfreeze={detailsCategory?.snoozed ? () => { void reviveCategory(detailsCategory, false); setShowCategoryDetails(false); } : undefined}
        onTransactionsChanged={refreshAffectedData}
        onEditActivity={(transaction, opener) => editActivityTransaction("category", transaction, opener)}
        transactionRevision={categoryTransactionRevision}
      /></DeferredMount>

      <DeferredMount active={withdrawCategory !== null}>      <SavingsWithdrawSheet
        savings={withdrawCategory}
        destinations={withdrawCategory
          ? categories.filter((c) => !isSavingsCategory(c) && !c.archived && getCategoryScope(c, accounts) === getCategoryScope(withdrawCategory, accounts))
          : []}
        onClose={() => setWithdrawCategory(null)}
        onSuccess={(message) => { setShowCategoryDetails(false); void refreshBudgetData(message); }}
      /></DeferredMount>

      <DeferredMount active={categoryManageMode !== null}>      <CategoryManageSheet
        open={categoryManageMode !== null}
        mode={categoryManageMode ?? "fund"}
        agreement={monthlySummary.contributionError ? undefined : monthlySummary.contributionAgreements?.find(a => a.month === homeMonth)}
        category={categoryManageCategory}
        month={homeMonth}
        accounts={displayAccounts}
        defaultScope={budgetScope}
        availableTypes={availableCategoryTypes}
        defaultType={categoryManageDefaultType}
        fundingAccountId={fundingAccountId}
        fundingInputsReady={fundingInputsReady}
        onClose={() => { setCategoryManageMode(null); setFundingAccountId(null); }}
        onSuccess={refreshBudgetData}
        zIndex={95}
      /></DeferredMount>


      {showPlanReceipt && <SavedPlanReceiptSheet month={homeMonth} scope={budgetScope} summary={monthlySummary} spending={budgetScope === "joint" && currentSummaryReady ? scopedMonthlySummary : undefined} categories={[...categories, ...frozenCategories]} accounts={accounts} onClose={() => setShowPlanReceipt(false)} />}
      <ContributionDetails open={showContributions} month={homeMonth} onMonthChange={setHomeMonth} currentAdvances={currentAdvances} personalScope={mode === "wife" ? "salma" : "anas"} initialPartner={contributionsPartner} onRecordContribution={recordContribution} focusRecordOnOpen={focusContributionRecord} restoreFocusTo={() => shortfallAnchor.current} status={contribStatus} loading={monthLoading} error={monthError || !!monthlySummary.contributionError} onClose={() => setShowContributions(false)} onRetry={() => { void fetchMonthlySummary(homeMonth).catch(() => {}); }} onChanged={() => { refreshBudgetData(); }} />

      {(accountDetailsLoaded || detailsAccount !== null) && <AccountDetailsSheet
        // Embedded in the Accounts pane, switching accounts starts each one fresh (no half-done check carried over).
        key={showManageScreen && accountsWide ? detailsAccount?.id : "sheet"}
        embedIn={showManageScreen && accountsWide ? accountsPane : null}
        contributions={!monthLoading && !monthError && !monthlySummary.contributionError && detailsAccount && !/saving/i.test(detailsAccount.label) && <ContributionEntry status={contribStatus} scope={scopeFromAccountLabel(detailsAccount.label) ?? budgetScope} onOpen={() => { const owner = scopeFromAccountLabel(detailsAccount.label); setDetailsAccount(null); openContributions(owner === "anas" || owner === "salma" ? owner : undefined); }} />}
        open={detailsAccount !== null}
        startBalanceCheck={startBalanceCheck}
        savedCountForReview={balanceChecks.reviewCounts.find(count => count.accountId === accountKey(detailsAccount?.id ?? ""))?.actualBalance}
        balanceCheck={balanceChecks.checks.find(check => check.accountId === accountKey(detailsAccount?.id ?? ""))}
        onBalanceCheckChanged={balanceChecks.refresh}
        onBalanceCheckSaved={balanceChecks.applySavedCheck}
        account={detailsAccount && (displayAccounts.find((a) => a.id === detailsAccount.id) ?? detailsAccount)}
        homeDetailAccounts={homeDetailAccounts}
        onSelectHomeAccount={accountId => {
          const next = homeDetailAccounts?.find(account => account.id === accountId);
          if (next) setDetailsAccount(accounts.find(account => account.id === accountId) ?? next);
        }}
        personalLabelScope={!showManageScreen && (detailsScope === "anas" || detailsScope === "salma")
          && (detailsScope === homeAccountScope || (budgetScope === "anas" && ownHubby && detailsScope === "anas")) ? detailsScope : undefined}
        transactions={transactions}
        historySnapshot={accountHistorySnapshot}
        historyRefreshing={monthLoading || budgetRefreshing || refreshState === "updating"}
        categories={categories}
        homeMonth={homeMonth}
        onClose={() => { setDetailsAccount(null); setStartBalanceCheck(false); }}
        onMove={(acct) => { setDetailsAccount(null); setTransferPreset(null); setTransferAccount(acct); }}
        onIncome={(acct) => { setDetailsAccount(null); setIncomeAccount(acct); }}
        fundChoices={fundChoices}
        onFundCategory={(acct, category) => {
          setFundingAccountId(acct.id);
          openFundCategory(category);
        }}
        onReconcileSuccess={(msg) => { refreshAccountsData(msg); }}
        onTransactionsChanged={() => { fetchTransactions(); refreshBudgetData(); }}
        onEditActivity={(transaction, opener) => editActivityTransaction("account", transaction, opener)}
      />}

      <DeferredMount active={incomeAccount !== null}>      <AccountIncomeSheet
        open={incomeAccount !== null}
        account={incomeAccount}
        onClose={() => setIncomeAccount(null)}
        onSuccess={refreshAccountsData}
      /></DeferredMount>

      <DeferredMount active={transferAccount !== null}>      <AccountTransferSheet
        open={transferAccount !== null}
        account={transferAccount}
        accounts={checkedAccounts}
        initialToAccountId={transferPreset?.toAccountId}
        initialAmount={transferPreset?.amount}
        initialNote={transferPreset?.note}
        context={transferPreset?.context}
        restoreFocusTo={transferPreset?.context ? () => shortfallAnchor.current : undefined}
        onClose={closeTransferSheet}
        onSuccess={(message) => {
          refreshAccountsData(message);
          fetchTransactions();
          refreshBudgetData();
          playMoneyMoved();
        }}
      /></DeferredMount>

      {showRebalance && rebalanceStatus !== "ready" && <RebalancePending
        failed={rebalanceStatus === "retry"}
        onClose={closeRebalance}
        onRetry={() => {
          setMonthLoading(true);
          restartFinancialReads(url => url.startsWith("/api/monthly-summary"));
          void fetchMonthlySummary(homeMonth).catch(() => {});
        }}
      />}
      <DeferredMount active={showRebalance && rebalanceStatus === "ready"}>
        <Suspense fallback={showRebalance && <RebalancePending onClose={closeRebalance} />}>
          <RebalanceSheet
        open={showRebalance && rebalanceStatus === "ready"}
        shortfall={settledShortfall && settledShortfall.balance[budgetScope] < -0.5 ? { amount: -settledShortfall.balance[budgetScope], kind: budgetScope === "joint" ? "joint" : "personal", onOpen: shortfallAction ? () => { setShowRebalance(false); shortfallAction.onClick(); } : undefined } : undefined}
        onClose={closeRebalance}
        categories={categories}
        accounts={accounts}
        homeMonth={homeMonth}
        monthlySummary={monthlySummary}
        budgetScope={budgetScope}
        readyToAssignByScope={readyToAssignByScope}
        jointUnassigned={jointUnassigned}
        estimateJointRebalance={estimateJointRebalance}
        dueBills={dueBills}
        canSuggestJarCover={!!billsData && !billsLoading && !billsError && !budgetRefreshing && refreshState === "idle" && readsAgree}
        onSuccess={() => {
          refreshBudgetData("Rebalance applied");
          if (!rebalanceReturnToAdd.current) playMoneyMoved();
          if (rebalanceReturnToAdd.current) {
            rebalanceReturnToAdd.current = false;
            setAddInForm(true);
            setShowAddModal(true);
          }
        }}
      />
        </Suspense>
      </DeferredMount>

      {draftOffer && !showAddModal && (
        <div role="dialog" aria-modal="true" aria-label="Restore expense draft" className="draft-restore-overlay">
          <div style={draftDialogStyle}>
            <h2 style={{ fontSize: 20 }}>Restore unfinished expense?</h2>
            <p style={{ color: "var(--text2)", lineHeight: 1.45 }}>A draft from {new Date(draftOffer.timestamp).toLocaleDateString()} is available. It will not be submitted automatically.</p>
            <div style={{ display: "flex", gap: 8 }}>
              <Button variant="secondary" size="regular" onClick={() => { try { localStorage.removeItem(`expenseDraft:v1:${mode}`); } catch {} setDraftOffer(null); }} style={{ flex: 1 }}>Discard</Button>
              <Button variant="primary" size="regular" onClick={() => { setAmount(draftOffer.amount); setName(draftOffer.name); setAccountId(accounts.some(a => a.id === draftOffer.accountId) ? draftOffer.accountId : ""); setCategoryId(categories.some(c => c.id === draftOffer.categoryId) ? draftOffer.categoryId : ""); setDate(draftOffer.date || today()); setRecurringRepeat(draftOffer.repeat === "Monthly" || draftOffer.repeat === "Yearly" ? draftOffer.repeat : "None"); setBudgetScope(draftOffer.scope); setDraftOffer(null); setAddInForm(true); setShowAddModal(true); }} style={{ flex: 1 }}>Restore</Button>
            </div>
          </div>
        </div>
      )}

    </AppShell>
  );
}


const refreshStatusStyle: CSSProperties = { minHeight: 20, padding: "2px 16px 0", textAlign: "right", color: "var(--muted)", fontSize: 12 };
const draftDialogStyle: CSSProperties = { width: "min(100%, 420px)", padding: 24, borderRadius: "var(--radius-sheet)", background: "var(--surface)", display: "grid", gap: 16 };

/** Load sheet code on first use, then preserve drafts and exit animations. */
function DeferredMount({ active, children }: { active: boolean; children: React.ReactNode }) {
  const [opened, setOpened] = useState(active);
  useEffect(() => { if (active) setOpened(true); }, [active]);
  return active || opened ? <>{children}</> : null;
}

/** The last value seen while not `settling`; null until there is one. Keeps a figure steady while its inputs refresh. */
function useSettled<T>(value: T, settling: boolean): T | null {
  const settled = useRef<T | null>(null);
  if (!settling) settled.current = value;
  return settled.current;
}


// Use the same account roles as the contribution calculation when no agreement exists.
function sourceContributionShare(accounts: Account[], partner: "anas" | "salma") {
  const match = partner === "anas" ? "hubb" : "wife";
  return accounts.find(account => !account.label.toLowerCase().includes("saving") &&
    account.label.toLowerCase().includes(match))?.contributionPercent ?? NaN;
}
