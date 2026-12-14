"use client";

import { useId, type CSSProperties } from "react";
import { Fact, Summary } from "./ui/Summary";
import { Money } from "./Money";
import { MascotHero } from "./mascot/MascotHero";
import type { CouplePlanOverview } from "./couple-hero-model";
import { fmt } from "./app-utils";
import { ChevronRightIcon } from "./ui/icons";
import "./couple-plan-hero.css";

type Props = { overview: CouplePlanOverview; saved?: boolean; onOpenPartner?: (partner: "anas" | "salma") => void; onOpenPlan?: () => void; shortfall?: { amount: number; onReview: () => void } };
const paths = { anas: "M 100 75 C 120 57 148 51 175 54", salma: "M 300 75 C 280 57 252 51 225 54" } as const;

export function CouplePlanHero({ overview, saved = false, onOpenPartner, onOpenPlan, shortfall }: Props) {
  const uid = useId().replace(/:/g, "");
  const partners = (["anas", "salma"] as const).map(partner => ({ partner, name: partner === "anas" ? "Anas" : "Salma", ...overview.partners[partner] }));
  const planDescription = overview.jointPlan > 0
    ? `Joint plan: ${fmt(overview.jointPlan)} MAD in assigned categories.`
    : "Joint plan: No category plan for this month.";
  const planAmount = overview.jointPlan > 0 ? fmt(Math.round(overview.jointPlan)) : "No plan";
  const planContent = <>
    <span className="couple-plan-center-label">Joint plan{saved && <span className="couple-plan-saved">Saved</span>}{onOpenPlan && <ChevronRightIcon size={12} aria-hidden="true" />}</span>
    <strong style={{ "--plan-length": planAmount.length } as CSSProperties}>{planAmount}</strong>
    {overview.jointPlan > 0 && <small>MAD</small>}
  </>;
  return <div className="couple-plan-hero">
    <div className="couple-plan-hero-visual">
      <svg viewBox="0 0 400 150" preserveAspectRatio="none" className="couple-plan-hero-paths" aria-hidden="true">
        <defs>{partners.map(({ partner, progress }) => progress != null && <mask key={partner} id={`${uid}-${partner}`}><path d={paths[partner]} pathLength="100" fill="none" stroke="white" strokeWidth="8" strokeDasharray={`${progress * 100} 100`} /></mask>)}</defs>
        {partners.map(({ partner, progress }) => <g key={partner}><path d={paths[partner]} pathLength="100" className="couple-plan-path-track" />{progress != null && <path d={paths[partner]} pathLength="100" className={`couple-plan-path-${partner}`} mask={`url(#${uid}-${partner})`} />}</g>)}
      </svg>
      {partners.map(({ partner, progress }) => <div className={`couple-plan-avatar couple-plan-avatar-${partner}`} key={partner} aria-hidden="true"><MascotHero look="light" variant="pool" scope={partner} level={progress ?? 0.5} spentPct={null} size={72} remember={false} /></div>)}
      {onOpenPlan ? <button type="button" className="couple-plan-center" aria-haspopup="dialog" aria-label={`${planDescription} View plan details.`}
        onClick={event => { event.currentTarget.focus({ preventScroll: true }); onOpenPlan(); }}>{planContent}</button>
        : <div className="couple-plan-center" aria-hidden="true">{planContent}</div>}
    </div>
    <div className="sr-only">{!onOpenPlan && `${planDescription} `}{saved && "Showing the saved plan while the latest figures load. "}{overview.partners.anas.confirmed ? "Curves show each partner’s contribution toward their agreed target." : "No confirmed contribution agreement; the curves do not show progress."}</div>
    {!overview.partners.anas.confirmed && <p className="couple-plan-estimate">No confirmed contribution agreement</p>}
    <div className="couple-plan-partners" aria-label="Partner contributions">
      {partners.map(({ partner, name, due, repayment, confirmed, progress, extra }) => {
        const showExtra = confirmed && due === 0 && (extra ?? 0) > 0;
        const nothingDue = confirmed && due === 0 && repayment === 0 && !showExtra;
        const dueLabel = showExtra ? `${fmt(extra ?? 0)} MAD extra contributed` : nothingDue ? "Nothing due" : `${confirmed ? "contribution due" : "estimated contribution needed"} ${fmt(due)} MAD`;
        const description = `${name}: ${dueLabel}${repayment > 0 ? `; ${fmt(repayment)} MAD owed to Couple separately` : ""}${progress != null ? `; ${Math.round(progress * 100)} percent of agreed target contributed` : ""}${onOpenPartner ? ". Open contributions" : ""}`;
        return <button type="button" className="couple-plan-partner" key={partner} onClick={() => onOpenPartner?.(partner)} disabled={!onOpenPartner} aria-label={description}><strong>{name}</strong><span>{showExtra ? <><Money value={extra ?? 0} currency /> extra</> : nothingDue ? "Nothing due" : <><Money value={due} currency /> {confirmed ? "due" : "estimated"}</>}</span>{repayment > 0 && <span><Money value={repayment} currency /> owed to Couple</span>}</button>;
      })}
    </div>
    {shortfall && <Summary className="couple-plan-shortfall"><Fact tone="danger" onClick={shortfall.onReview} label={`Fund Joined: ${fmt(shortfall.amount)} MAD needed`}>Joined needs {fmt(shortfall.amount)} MAD</Fact></Summary>}
  </div>;
}
