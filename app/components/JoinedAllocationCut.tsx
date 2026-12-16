"use client";

import { useState } from "react";
import type { AllocationCutPreview } from "@/lib/joined-allocation-cut";
import { Money } from "./Money";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { SingleSelectMenu } from "./ui/SingleSelectMenu";
import { useBlockingSave } from "./ui/SavingCover";

export function JoinedAllocationCut({ preview, onSaving, onSaved }: {
  preview: AllocationCutPreview; onSaving: (saving: boolean) => void; onSaved: () => void;
}) {
  const [selected, setSelected] = useState(preview.choices[0]?.categoryId);
  const [error, setError] = useState("");
  const saveRun = useBlockingSave();
  const choice = preview.choices.find(item => item.categoryId === selected);
  const combined = preview.combined;
  if (!choice && !combined?.length) return null;

  const confirm = async () => {
    if (error || saveRun.saving) return;
    onSaving(true);
    try {
      await saveRun.run(async () => {
        const response = await fetch("/api/monthly-planning/shortfall-cut", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            month: preview.month, gap: preview.gap, version: preview.version,
            ...(combined ? { cuts: combined.map(({ categoryId, available, amount, revision }) =>
              ({ categoryId, available, amount, revision })) }
              : { categoryId: choice?.categoryId, expectedAvailable: choice?.available, revision: choice?.revision }),
          }),
        });
        const body = await response.json();
        if (!response.ok || body.saved !== true) throw new Error(body.error || "Couldn’t confirm the cut. Check the budget before trying again.");
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error && e.message !== "Load failed" && e.message !== "Failed to fetch"
        ? e.message : "Couldn’t confirm the cut. Check the budget before trying again.");
    } finally { onSaving(false); }
  };

  return <section className="shortfall-cut" aria-label={combined ? "Allocations to reduce" : "Allocation to reduce"}>
    {combined ? <dl className="shortfall-cut-values">
        {combined.map(line => <div key={line.categoryId} className="shortfall-cut-row">
          <dt>{line.name}<span className="shortfall-cut-left"><Money value={line.afterAvailable} currency /> left</span></dt>
          <dd>−<Money value={line.amount} currency /></dd>
        </div>)}
        <div className="shortfall-cut-row"><dt>Total reduction</dt><dd><Money value={preview.gap} currency /></dd></div>
        <div className="shortfall-cut-row shortfall-cut-result"><dt>Gap after cuts</dt><dd aria-live="polite"><Money value={preview.afterGap} currency /></dd></div>
      </dl> : choice && <>
        {preview.choices.length > 1
          ? <SingleSelectMenu label="Jar to reduce" rowLabel="Jar" value={choice.categoryId}
              items={preview.choices.map(item => ({ value: item.categoryId, label: item.name }))}
              onChange={setSelected} />
          : <div className="shortfall-cut-row"><span>Jar</span><strong>{choice.name}</strong></div>}
        <dl className="shortfall-cut-values">
          <div className="shortfall-cut-row"><dt>Reduce by</dt><dd><Money value={preview.gap} currency /></dd></div>
          <div className="shortfall-cut-row"><dt>Left in jar</dt><dd><Money value={choice.afterAvailable} currency /></dd></div>
          <div className="shortfall-cut-row shortfall-cut-result"><dt>Gap after cut</dt><dd aria-live="polite"><Money value={preview.afterGap} currency /></dd></div>
        </dl>
      </>}
    <p className="contribution-note">Agreed contributions stay the same.</p>
    {error ? <Banner tone="danger" compact role="alert">{error}</Banner>
      : <Button variant="primary" block disabled={saveRun.saving} onClick={() => void confirm()}>
          {combined ? "Confirm allocation cuts" : "Confirm allocation cut"}
        </Button>}
  </section>;
}
