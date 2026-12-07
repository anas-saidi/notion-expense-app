import type { CouplePlanOverview } from "../app/components/couple-hero-model";

const KEY = "finance-home-overview:v1";
const MAX_AGE = 24 * 60 * 60 * 1000;
type StorageAccess = Pick<Storage, "getItem" | "setItem">;

function validOverview(value: unknown): value is CouplePlanOverview {
  if (!value || typeof value !== "object") return false;
  const v = value as CouplePlanOverview;
  return Number.isFinite(v.jointPlan) && ["anas", "salma"].every(partner => {
    const p = v.partners?.[partner as "anas" | "salma"];
    return !!p && Number.isFinite(p.due) && Number.isFinite(p.repayment)
      && p.due >= 0 && p.repayment >= 0 && typeof p.confirmed === "boolean"
      && (p.progress === null || (Number.isFinite(p.progress) && p.progress >= 0 && p.progress <= 1));
  });
}

/** Used only to display a last-good overview, never for amounts on a form or a write. */
export function readHomeOverview(storage: StorageAccess, owner: string, month: string, now = Date.now()): CouplePlanOverview | null {
  try {
    const saved = JSON.parse(storage.getItem(KEY) ?? "null");
    if (!saved || saved.owner !== owner || saved.month !== month || !Number.isFinite(saved.at)
      || saved.at > now || now - saved.at >= MAX_AGE || !validOverview(saved.overview)) return null;
    return saved.overview;
  } catch { return null; }
}

export function saveHomeOverview(storage: StorageAccess, owner: string, month: string, overview: CouplePlanOverview, now = Date.now()) {
  if (!owner || !validOverview(overview)) return;
  try { storage.setItem(KEY, JSON.stringify({ owner, month, at: now, overview })); } catch { /* Only a convenience. */ }
}

export async function overviewOwner(email: string): Promise<string | null> {
  try {
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email.trim().toLowerCase()));
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
  } catch { return null; }
}
