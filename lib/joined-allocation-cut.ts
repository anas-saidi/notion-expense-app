import { cents, money } from "./contribution-agreements";

export type AllocationCut = {
  categoryId: string; name: string; available: number; afterAvailable: number; revision: string;
};
export type CombinedCutLine = AllocationCut & { amount: number };
export type CombinedCutInput = Pick<AllocationCutInput, "month" | "gap" | "version"> & {
  cuts: Array<Pick<CombinedCutLine, "categoryId" | "available" | "revision" | "amount">>;
};
export const MAX_COMBINED_CUTS = 5;
export function suggestCombinedCut(gap: number, eligible: Array<Omit<CombinedCutLine, "afterAvailable" | "amount"> & { cap: number }>) {
  let remaining = cents(gap);
  const cuts: CombinedCutLine[] = [];
  const ranked = [...eligible].sort((a, b) => b.cap - a.cap || a.categoryId.localeCompare(b.categoryId));
  for (const { cap, ...jar } of ranked.slice(0, MAX_COMBINED_CUTS)) {
    const take = Math.min(remaining, cents(cap));
    if (take <= 0) break;
    const amount = take / 100;
    cuts.push({ ...jar, amount, afterAvailable: money(jar.available - amount) });
    remaining -= take;
    if (remaining === 0) return cuts.length > 1 ? cuts : undefined;
  }
  return undefined;
}
export function verifyCombinedCut(preview: AllocationCutPreview | undefined, input: CombinedCutInput) {
  if (!preview || preview.month !== input.month || preview.gap !== input.gap || preview.version !== input.version ||
      preview.afterGap !== 0 || !preview.combined || preview.combined.length !== input.cuts.length) return;
  return preview.combined.every((line, i) => {
    const cut = input.cuts[i];
    return line.categoryId === cut.categoryId && line.amount === cut.amount &&
      line.available === cut.available && line.revision === cut.revision;
  }) ? preview.combined : undefined;
}
export type AllocationCutPreview = {
  month: string; gap: number; afterGap: number; version: string; choices: AllocationCut[]; combined?: CombinedCutLine[];
};
export type AllocationCutInput = {
  month: string; gap: number; version: string; categoryId: string;
  expectedAvailable: number; revision: string;
};
export function verifyReviewedCut(preview: AllocationCutPreview | null, input: AllocationCutInput) {
  if (!preview || preview.month !== input.month || preview.gap !== input.gap ||
      preview.version !== input.version || preview.afterGap !== 0) return undefined;
  return preview.choices.find(choice => choice.categoryId === input.categoryId &&
    choice.available === input.expectedAvailable && choice.revision === input.revision);
}

/** Only one optional jar may be cut; don't combine cuts or touch accrued spending. */
export function fullAllocationCut(gap: number, available: number | null, currentAllocation: number) {
  if (available == null || ![gap, available, currentAllocation].every(Number.isFinite)) return null;
  if (Math.round(gap) <= 0 || cents(available) < cents(gap) || cents(currentAllocation) < cents(gap)) return null;
  return money(available - gap);
}
