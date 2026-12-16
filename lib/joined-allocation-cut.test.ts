import { describe, expect, it } from "vitest";
import { fullAllocationCut, verifyReviewedCut, type AllocationCutInput, type AllocationCutPreview } from "./joined-allocation-cut";
const preview: AllocationCutPreview = { month: "2026-12", gap: 89.24, afterGap: 0, version: "v1", choices: [
  { categoryId: "jar", name: "Dining out", available: 160.50, afterAvailable: 71.26, revision: "r1" },
] };
const input: AllocationCutInput = { month: "2026-12", gap: 89.24, version: "v1", categoryId: "jar", expectedAvailable: 160.50, revision: "r1" };
describe("cover a Joined gap with one verified cut", () => {
  it("preserves cents and only cuts unspent money in the current allocation", () => {
    expect(fullAllocationCut(89.24, 160.50, 120)).toBe(71.26);
    expect(fullAllocationCut(89.24, 89.24, 89.24)).toBe(0);
    expect(fullAllocationCut(89.24, 89.23, 120)).toBeNull();
    expect(fullAllocationCut(89.24, 120, 89.23)).toBeNull();
    expect(fullAllocationCut(89.24, null, 500)).toBeNull();
  });
  it("requires the exact reviewed gap, agreement, available amount and fund revision", () => {
    expect(verifyReviewedCut(preview, input)).toEqual(preview.choices[0]);
    for (const change of [{month: "2027-01"}, {gap: 89.25}, {version: "v2"}, {categoryId:"rent"}, {expectedAvailable: 159}, {revision:"r2"}]) {
      expect(verifyReviewedCut(preview, {...input, ...change})).toBeUndefined();
    }
    expect(verifyReviewedCut({...preview, afterGap: 1}, input)).toBeUndefined();
  });
});
