import { cents, money } from "./contribution-agreements";

export type AllocationCut = {
  categoryId: string; name: string; available: number; afterAvailable: number; revision: string;
};
export type AllocationCutPreview = {
  month: string; gap: number; afterGap: number; version: string; choices: AllocationCut[];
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
