import type { Account, BudgetScope } from "../app/components/app-types";
import { fmt, isSavingsAccount, scopeFromAccountLabel } from "../app/components/app-utils";

/** Recognize the same household identities as session mode, but fail closed on ambiguity. */
export function homeAccountViewer(user: { name?: string | null; email?: string | null } | null) {
  if (!user?.email) return null;
  const identity = `${user.name ?? ""} ${user.email}`.toLowerCase();
  const isSalma = identity.includes("salma") || identity.includes("wife");
  const isAnas = identity.includes("anas") || identity.includes("husband");
  return isSalma === isAnas ? null : isSalma ? "salma" as const : "anas" as const;
}

export function homeAccountScopeFor(view: BudgetScope, signedIn: Exclude<BudgetScope, "joint"> | null): BudgetScope | null {
  if (view === "joint" || view === signedIn) return view;
  // Anas requested a Home shortcut to the Wife account already available to
  // him in Accounts. This is one-way presentation, not an access-control rule.
  return view === "salma" && signedIn === "anas" ? view : null;
}

export function homeAccountsFor(accounts: Account[], scope: BudgetScope | null): Account[] {
  if (!scope) return [];
  return accounts.filter(account => scopeFromAccountLabel(account.label) === scope)
    .sort((a, b) => Number(isSavingsAccount(a)) - Number(isSavingsAccount(b)));
}

export function shortenPersonalAccountLabel(label: string, scope: Exclude<BudgetScope, "joint">) {
  const owner = scope === "anas" ? "(?:hubby|husband|anas)" : "(?:wife|salma)";
  return label.replace(new RegExp(`^${owner}(?:\\s*:\\s*|\\s+|$)`, "i"), "")
    .replace(new RegExp(`\\s*\\(\\s*${owner}\\s*\\)\\s*$`, "i"), "").trim();
}

export function homeAccountLabel(account: Account, scope: BudgetScope, multiple: boolean) {
  if (scope === "joint") {
    return account.label === "Joined" ? multiple && account.type && !/^joined$/i.test(account.type)
      ? `Joined ${account.type}` : "Joined account" : account.label;
  }
  return shortenPersonalAccountLabel(account.label, scope) || account.type || "Account";
}

/** Reserve enough width for the exact displayed amount and currency on a phone tile.
 * The container query separately checks the actual width and root text size. */
export function canShowHomeAccountTiles(accounts: readonly Pick<Account, "balance">[]) {
  return accounts.length === 2 && accounts.every(({ balance }) => {
    if (balance == null) return true; // The existing "Unavailable" state fits.
    if (!Number.isFinite(balance)) return false;
    const amount = fmt(balance);
    return amount.split(",")[0].length <= 6 && amount.length <= 9;
  });
}
