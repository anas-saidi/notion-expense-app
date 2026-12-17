import type { Account, BudgetScope, Category, Transaction } from "./app-types";

/**
 * Parse one number token. Accepts "." or "," as the decimal mark (fr-MA
 * displays "1.234,50"); when both appear, the last one is the decimal mark
 * and the others are thousands separators. Returns null if malformed.
 */
function parseNumberToken(token: string): number | null {
  if (!token) return null;
  const lastDot = token.lastIndexOf(".");
  const lastComma = token.lastIndexOf(",");
  let normalized: string;
  if (lastDot !== -1 && lastComma !== -1) {
    const decimalMark = lastDot > lastComma ? "." : ",";
    const thousandsMark = decimalMark === "." ? "," : ".";
    const [intPart, fracPart, ...rest] = token.split(decimalMark);
    if (rest.length > 0) return null;
    if (!new RegExp(`^\\d{1,3}(\\${thousandsMark}\\d{3})*$`).test(intPart)) return null;
    normalized = `${intPart.split(thousandsMark).join("")}.${fracPart}`;
  } else {
    normalized = token.replace(",", ".");
  }
  return /^(\d+\.?\d*|\.\d+)$/.test(normalized) ? parseFloat(normalized) : null;
}

/**
 * Safely evaluate a simple arithmetic expression string (+ - * /).
 * No eval() — uses a recursive descent parser. Rounds to cents.
 * Returns null for empty or invalid input (unparsed characters, malformed
 * numbers, division by zero, dangling operators).
 */
export function parseAmount(input: string): number | null {
  const s = input.replace(/[\s  ]/g, "");
  if (!s) return null;
  let pos = 0;

  function parseExpr(): number | null {
    let left = parseTerm();
    while (left !== null && pos < s.length && (s[pos] === "+" || s[pos] === "-")) {
      const op = s[pos++];
      const right = parseTerm();
      if (right === null) return null;
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseFactor();
    while (left !== null && pos < s.length && (s[pos] === "*" || s[pos] === "/")) {
      const op = s[pos++];
      const right = parseFactor();
      if (right === null || (op === "/" && right === 0)) return null;
      left = op === "*" ? left * right : left / right;
    }
    return left;
  }

  function parseFactor(): number | null {
    const neg = s[pos] === "-";
    if (neg) pos++;
    const start = pos;
    while (pos < s.length && /[0-9.,]/.test(s[pos])) pos++;
    const n = parseNumberToken(s.slice(start, pos));
    if (n === null) return null;
    return neg ? -n : n;
  }

  const result = parseExpr();
  if (result === null || pos < s.length || !isFinite(result)) return null;
  const rounded = Math.round(result * 100) / 100;
  return rounded === 0 ? 0 : rounded; // normalize -0
}

/** Like parseAmount, but returns 0 for empty or invalid input. */
export function evalExpr(input: string): number {
  return parseAmount(input) ?? 0;
}

/** Returns true when the input string looks like an expression (contains operators after digits) */
export function isExpression(input: string): boolean {
  return /[0-9][+\-*/][0-9]/.test(input.replace(/\s/g, ""));
}

const toLocalDateString = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const today = () => toLocalDateString(new Date());

/** Current month as "YYYY-MM", in local time. */
export const currentMonth = () => today().slice(0, 7);

/**
 * Category Available is a Notion formula relative to today, so it only means
 * something for the current month (and planning ahead). For past months the
 * app shows 0 rather than today's figure.
 */
export const isPastMonth = (month: string) => month < currentMonth();

export const shiftDate = (dateStr: string, days: number) => {
  const date = new Date(`${dateStr}T00:00:00`);
  date.setDate(date.getDate() + days);
  return toLocalDateString(date);
};

export const MONEY_CURRENCY = "MAD";

// Reuse the two exact display formats instead of resolving the locale for each
// amount in every row of a freshly opened Budget.
const wholeMad = new Intl.NumberFormat("fr-MA", {minimumFractionDigits: 0, maximumFractionDigits: 2});
const fractionalMad = new Intl.NumberFormat("fr-MA", {minimumFractionDigits: 2, maximumFractionDigits: 2});
export const fmt = (n: number) => (Number.isInteger(n) ? wholeMad : fractionalMad).format(n);

export const fmtDate = (d: string) => {
  if (!d) return "";
  const dt = new Date(`${d}T00:00:00`);
  return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

export const monthBounds = (dateStr: string) => {
  const [year, month] = dateStr.split("-").map(Number);
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const endDate = new Date(year, month, 0);
  const end = toLocalDateString(endDate);
  return { start, end };
};

export const BUDGET_SCOPE_LABELS: Record<BudgetScope, string> = {
  joint: "Couple",
  anas: "Anas",
  salma: "Salma",
};

export const isSavingsAccount = (account: Account) => {
  const value = account.type?.toLowerCase() ?? "";
  return value.includes("saving");
};

export const getBalanceByScope = (accounts: Account[]): Record<BudgetScope, number> => {
  const norm = (value: string) => value.toLowerCase();

  const salmaTotal = accounts.reduce((sum, account) => {
    if (isSavingsAccount(account)) return sum;
    if (!norm(account.label).includes("wife")) return sum;
    return sum + (account.balance ?? 0);
  }, 0);

  const anasTotal = accounts.reduce((sum, account) => {
    if (isSavingsAccount(account)) return sum;
    if (!norm(account.label).includes("hubb")) return sum;
    return sum + (account.balance ?? 0);
  }, 0);

  const jointTotal = accounts.reduce((sum, account) => {
    if (isSavingsAccount(account)) return sum;
    if (!norm(account.label).includes("joined")) return sum;
    return sum + (account.balance ?? 0);
  }, 0);

  return {
    joint: jointTotal,
    salma: salmaTotal,
    anas: anasTotal,
  };
};

/** Savings cash already covers its allocations; only a deficit needs personal money. */
export const getSavingsReservationByScope = (accounts: Account[]): Record<"anas" | "salma", number> => {
  const reserved = { anas: 0, salma: 0 };
  for (const account of accounts) {
    if (!isSavingsAccount(account)) continue;
    const owner = scopeFromAccountLabel(account.label);
    if (owner === "anas" || owner === "salma") {
      reserved[owner] += Math.max(0, -(account.readyToAssign ?? 0));
    }
  }
  return reserved;
};

/** Each partner's ready-to-assign after unfunded savings and what they still owe Joint. */
const personalReadyAndDue = (
  accounts: Account[],
  contributionRemaining?: Partial<Record<Exclude<BudgetScope, "joint">, number>>,
) => {
  const norm = (value: string) => value.toLowerCase();
  const matches = (account: Account, scope: "anas" | "salma") =>
    !isSavingsAccount(account) && norm(account.label).includes(scope === "anas" ? "hubb" : "wife");
  const ready = (scope: "anas" | "salma") =>
    accounts.reduce((sum, account) => matches(account, scope) ? sum + (account.readyToAssign ?? 0) : sum, 0);
  const notionDue = (scope: "anas" | "salma") =>
    accounts.reduce((sum, account) => matches(account, scope) ? sum + Math.max(0, account.jointDue ?? 0) : sum, 0);
  const savings = getSavingsReservationByScope(accounts);
  return {
    anasReady: ready("anas") - savings.anas,
    salmaReady: ready("salma") - savings.salma,
    anasDue: contributionRemaining?.anas ?? notionDue("anas"),
    salmaDue: contributionRemaining?.salma ?? notionDue("salma"),
  };
};

export const getLeftToAssignByScope = (
  accounts: Account[],
  contributionRemaining?: Partial<Record<Exclude<BudgetScope, "joint">, number>>,
): Record<BudgetScope, number> => {
  const { anasReady, salmaReady, anasDue, salmaDue } = personalReadyAndDue(accounts, contributionRemaining);
  const salma = Math.max(0, salmaReady - salmaDue);
  const anas = Math.max(0, anasReady - anasDue);

  return {
    joint: salma + anas,
    salma,
    anas,
  };
};

/**
 * Signed version of what's left once categories and dues are covered — negative
 * means the accounts don't cover it ("short by"). Personal: ready − unfunded savings − owed to Joint.
 * Joint: the joint account's ready plus what the partners still owe it, since
 * Joint may fund ahead of contributions that are on their way.
 */
export const getAssignBalanceByScope = (
  accounts: Account[],
  contributionRemaining?: Partial<Record<Exclude<BudgetScope, "joint">, number>>,
): Record<BudgetScope, number> => {
  const { anasReady, salmaReady, anasDue, salmaDue } = personalReadyAndDue(accounts, contributionRemaining);
  return {
    joint: accounts.filter(account => !isSavingsAccount(account) && /joined|joint/i.test(account.label)).reduce((sum, account) => sum + (account.readyToAssign ?? 0), 0) + anasDue + salmaDue,
    anas: anasReady - anasDue,
    salma: salmaReady - salmaDue,
  };
};

/**
 * Each account's unassigned is its balance minus what its jars hold. When the two disagree, the account and
 * category reads came from different moments (one refreshed, the other not yet), so totals built on them are wrong.
 */
export const accountsAgreeWithCategories = (accounts: Account[], categories: Category[]) => {
  const norm = (id: string) => id.replace(/-/g, "").toLowerCase();
  return accounts.every(account => {
    if (account.readyToAssign == null || account.balance == null) return true;
    const held = categories.reduce((sum, c) => c.defaultAccount && norm(c.defaultAccount) === norm(account.id) ? sum + (c.available ?? 0) : sum, 0);
    return Math.abs(account.balance - held - account.readyToAssign) <= 1;
  });
};

/** One line of "why short": the figure, and whether it adds to the shortfall (+1) or covers it (-1). */
export type ShortfallPart = { label: string; amount: number; sign: 1 | -1 };
/**
 * The parts of `getAssignBalanceByScope` for one scope, so "X short" can show its working. They add up to the
 * shortfall: Joint = jars − Joined − contributions to come + advances owed back; personal = jars − account + savings
 * not moved yet + owed to Couple.
 */
export const shortfallBreakdown = (
  scope: BudgetScope,
  accounts: Account[],
  contributionRemaining: Partial<Record<Exclude<BudgetScope, "joint">, number>> | undefined,
  advanceReserve: number,
): ShortfallPart[] => {
  const { anasDue, salmaDue } = personalReadyAndDue(accounts, contributionRemaining);
  const own = accounts.filter(a => !isSavingsAccount(a) && (scope === "joint" ? /joined|joint/i.test(a.label) : scopeFromAccountLabel(a.label) === scope));
  const balance = own.reduce((sum, a) => sum + (a.balance ?? 0), 0);
  const jars = balance - own.reduce((sum, a) => sum + (a.readyToAssign ?? 0), 0);
  const holder = own.length === 1 ? accountDisplayName(own[0].label) : scope === "joint" ? "Joined" : "Your accounts";
  const parts: (ShortfallPart | false)[] = scope === "joint" ? [
    { label: "Joint jars hold", amount: jars, sign: 1 },
    balance >= 0 ? { label: `${holder} has`, amount: balance, sign: -1 } : { label: `${holder} is overdrawn by`, amount: -balance, sign: 1 },
    anasDue + salmaDue > 0.5 && { label: "Contributions still to come", amount: anasDue + salmaDue, sign: -1 },
    advanceReserve > 0.5 && { label: "Kept for advances owed back", amount: advanceReserve, sign: 1 },
  ] : [
    { label: "Your jars hold", amount: jars, sign: 1 },
    balance >= 0 ? { label: `${holder} has`, amount: balance, sign: -1 } : { label: `${holder} is overdrawn by`, amount: -balance, sign: 1 },
    getSavingsReservationByScope(accounts)[scope] > 0.5 && { label: "Savings not moved yet", amount: getSavingsReservationByScope(accounts)[scope], sign: 1 },
    (scope === "anas" ? anasDue : salmaDue) > 0.5 && { label: "Still owed to Couple", amount: scope === "anas" ? anasDue : salmaDue, sign: 1 },
  ];
  return parts.filter((p): p is ShortfallPart => !!p);
};

/**
 * Adds `assignable` to each account: personal accounts reserve unfunded savings
 * and what they still owe Joint before funding any more categories.
 * With one personal account per partner (the usual case) it carries the live due;
 * with several, each keeps back its own stored due. Joint and savings are unchanged.
 */
export const withAssignable = (
  accounts: Account[],
  contributionRemaining?: Partial<Record<Exclude<BudgetScope, "joint">, number>>,
): Account[] => {
  const personalScope = (account: Account): "anas" | "salma" | null => {
    if (isSavingsAccount(account)) return null;
    const label = account.label.toLowerCase();
    return label.includes("hubb") ? "anas" : label.includes("wife") ? "salma" : null;
  };
  const countByScope = { anas: 0, salma: 0 };
  for (const account of accounts) {
    const scope = personalScope(account);
    if (scope) countByScope[scope] += 1;
  }
  const savings = getSavingsReservationByScope(accounts);
  const savingsByAccount = new Map<string, number>();
  for (const scope of ["anas", "salma"] as const) {
    const personal = accounts.filter(account => personalScope(account) === scope);
    let remaining = Math.round(savings[scope] * 100);
    for (const account of personal) {
      const reserved = Math.min(remaining, Math.max(0, Math.round((account.readyToAssign ?? 0) * 100)));
      savingsByAccount.set(account.id, reserved / 100);
      remaining -= reserved;
    }
    // Keep an uncovered reservation visible as a signed shortfall.
    if (remaining > 0 && personal.length) {
      const first = personal[0].id;
      savingsByAccount.set(first, (savingsByAccount.get(first) ?? 0) + remaining / 100);
    }
  }
  return accounts.map((account) => {
    const scope = personalScope(account);
    if (!scope && !isSavingsAccount(account) && /joined|joint/i.test(account.label) && account.unassignedIncome) {
      return { ...account, assignable: Math.max(account.readyToAssign ?? 0, account.unassignedIncome) };
    }
    if (!scope || account.readyToAssign === null) return { ...account, assignable: account.readyToAssign };
    const storedDue = Math.max(0, account.jointDue ?? 0);
    const due = countByScope[scope] === 1 ? contributionRemaining?.[scope] ?? storedDue : storedDue;
    return { ...account, assignable: account.readyToAssign - due - (savingsByAccount.get(account.id) ?? 0) };
  });
};

/** What can be assigned from an account: `assignable` when derived, else Notion's ready to assign. */
export const assignableOf = (account: Account): number | null => account.assignable ?? account.readyToAssign;

/**
 * Money literally sitting in the joint bank account(s) that hasn't been
 * assigned to any category yet — distinct from `getLeftToAssignByScope`,
 * which sums the *personal* accounts' ready-to-assign (money each partner
 * could still contribute to joint budgets).
 */
export const getJointAccountUnassigned = (accounts: Account[]): number => {
  const norm = (value: string) => value.toLowerCase();
  return accounts.reduce((sum, account) => {
    if (isSavingsAccount(account)) return sum;
    if (!norm(account.label).includes("joined")) return sum;
    return sum + ((account.unassignedIncome ?? 0) > 0 ? Math.max(account.readyToAssign ?? 0, account.unassignedIncome!) : account.readyToAssign ?? 0);
  }, 0);
};

/** "Hubby Account" reads as "Hubby": every row is already an account, so the suffix only repeats itself. */
export const accountDisplayName = (label: string) => label.replace(/\s+account\s*$/i, "").trim() || label;
export const withDisplayNames = <T extends { label: string }>(accounts: T[]): T[] =>
  accounts.map(account => ({ ...account, label: accountDisplayName(account.label) }));

export const scopeFromAccountLabel = (label: string): BudgetScope | null => {
  const l = label.toLowerCase();
  if (l.includes("hubb") || l.includes("husband") || l.includes("anas")) return "anas";
  if (l.includes("wife") || l.includes("salma")) return "salma";
  if (l.includes("joined") || l.includes("joint")) return "joint";
  // The existing unnamed Saving Account belongs to Anas.
  if (l.includes("saving")) return "anas";
  return null;
};

export const getCategoryScope = (category: Category, accounts?: Account[]): BudgetScope | null => {
  if (category.isTeamFund) return "joint";

  const owner = category.owner?.trim().toLowerCase();
  if (owner?.includes("anas") || owner?.includes("hubb") || owner?.includes("husband")) return "anas";
  if (owner?.includes("salma") || owner?.includes("wife")) return "salma";

  if (category.type.some((value) => {
    const normalized = value.toLowerCase();
    return normalized.includes("team") || normalized.includes("household");
  })) {
    return "joint";
  }

  // Fall back to category name — catches cases where Owner field isn't set in Notion
  // but the name itself encodes the owner (e.g. "Hubby Family", "Salma Personal")
  const name = category.name?.trim().toLowerCase() ?? "";
  if (name.includes("hubb") || name.includes("husband") || name.startsWith("anas")) return "anas";
  if (name.includes("wife") || name.startsWith("salma")) return "salma";

  // Fall back to default account label — reliable when Owner field isn't writable
  if (accounts && category.defaultAccount) {
    const account = accounts.find((a) => a.id === category.defaultAccount);
    if (account) {
      const fromAccount = scopeFromAccountLabel(account.label);
      if (fromAccount) return fromAccount;
    }
  }

  return null;
};

export const categoryMatchesScope = (
  category: Category,
  scope: BudgetScope,
  accounts?: Account[],
) => getCategoryScope(category, accounts) === scope;

export const resolveTransactionScopes = (
  transaction: Transaction,
  categories: Category[],
  accounts?: Account[],
) : BudgetScope[] => {
  const categoryScope = (id: string | null | undefined) => {
    if (!id) return null;
    const category = categories.find(entry => entry.id === id);
    return category ? getCategoryScope(category, accounts) : null;
  };
  const accountScope = (id: string | null | undefined) => {
    if (!id || !accounts) return null;
    const account = accounts.find(entry => entry.id === id);
    return account ? scopeFromAccountLabel(account.label) : null;
  };
  const unique = (values: Array<BudgetScope | null>) => [...new Set(values.filter(Boolean))] as BudgetScope[];

  if (transaction.type === "Transfer") {
    return unique([
      categoryScope(transaction.fromCategoryId), categoryScope(transaction.toCategoryId),
      accountScope(transaction.fromAccountId), accountScope(transaction.toAccountId),
    ]);
  }
  if (transaction.type === "Income") {
    return unique([accountScope(transaction.toAccountId), accountScope(transaction.accountId)]);
  }
  return unique([categoryScope(transaction.category) ?? accountScope(transaction.accountId)]);
};

export const transactionMatchesScope = (
  transaction: Transaction,
  categories: Category[],
  scope: BudgetScope,
  accounts?: Account[],
) => {
  return resolveTransactionScopes(transaction, categories, accounts).includes(scope);
};

export const isExpenseTransaction = (transaction: Transaction) =>
  transaction.type === "Expense" || transaction.type == null;

export const expenseBalancePreview = ({
  currentAccountId,
  currentBalance,
  originalAccountId,
  originalAmount,
  editedAmount,
}: {
  currentAccountId: string;
  currentBalance: number | null;
  originalAccountId: string;
  originalAmount: number;
  editedAmount: number;
}) => currentBalance == null
  ? null
  : currentAccountId === originalAccountId
    ? currentBalance + originalAmount - editedAmount
    : currentBalance - editedAmount;

export const comparisonPeriods = (selectedMonth: string, now = new Date()) => {
  const [year, month] = selectedMonth.split("-").map(Number);
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const selectedEndDay = new Date(year, month, 0).getDate();
  const isCurrent = selectedMonth === currentMonth;
  const currentDay = isCurrent ? Math.min(now.getDate(), selectedEndDay) : selectedEndDay;
  const previous = new Date(year, month - 2, 1);
  const previousEndDay = new Date(previous.getFullYear(), previous.getMonth() + 1, 0).getDate();
  const previousDay = Math.min(currentDay, previousEndDay);
  const pad = (value: number) => String(value).padStart(2, "0");
  return {
    current: { start: `${selectedMonth}-01`, end: `${selectedMonth}-${pad(currentDay)}` },
    previous: {
      start: `${previous.getFullYear()}-${pad(previous.getMonth() + 1)}-01`,
      end: `${previous.getFullYear()}-${pad(previous.getMonth() + 1)}-${pad(previousDay)}`,
    },
  };
};

export const categoryIdMatchesScope = (
  categoryId: string | null | undefined,
  categories: Category[],
  scope: BudgetScope,
) => {
  if (!categoryId) return true;
  const category = categories.find((entry) => entry.id === categoryId);
  if (!category) return true;
  return categoryMatchesScope(category, scope);
};

/**
 * Whether an expense needs budget in its category first. Only the spending
 * this entry adds is checked: when editing an expense in the same category,
 * its original amount is already counted in `available`, so fixing a name or
 * lowering the amount is never blocked. An overspent category (available
 * below zero) counts as unfunded rather than slipping past the check.
 */
export const expenseBudgetGate = ({
  available,
  amount,
  originalAmount = 0,
}: {
  available: number | null;
  amount: number;
  /** Original amount when editing an expense that stays in the same category. */
  originalAmount?: number;
}) => {
  const added = amount - originalAmount;
  if (available === null || added <= 0.005) return { unfunded: false, overBudget: false, shortfall: 0 };
  if (available <= 0.005) return { unfunded: true, overBudget: false, shortfall: Math.round(added * 100) / 100 };
  const shortfall = Math.round((added - available) * 100) / 100;
  return shortfall > 0.005
    ? { unfunded: false, overBudget: true, shortfall }
    : { unfunded: false, overBudget: false, shortfall: 0 };
};
