"use client";

import { useId } from "react";
import { Money } from "./Money";
import { MascotHero } from "./mascot/MascotHero";
import type { CouplePlanOverview } from "./couple-hero-model";
import { fmt } from "./app-utils";
import "./couple-plan-hero.css";

type Props = { overview: CouplePlanOverview; onOpenPartner?: (partner: "anas" | "salma") => void };
const paths = { anas: "M 100 75 C 120 57 148 51 175 54", salma: "M 300 75 C 280 57 252 51 225 54" } as const;

export function CouplePlanHero({ overview, onOpenPartner }: Props) {
  const uid = useId().replace(/:/g, "");
  const partners = (["anas", "salma"] as const).map(partner => ({ partner, name: partner === "anas" ? "Anas" : "Salma", ...overview.partners[partner] }));
  return <div className="couple-plan-hero">
    <div className="couple-plan-hero-visual" aria-hidden="true">
      <svg viewBox="0 0 400 150" preserveAspectRatio="none" className="couple-plan-hero-paths">
        <defs>{partners.map(({ partner, progress }) => progress != null && <mask key={partner} id={`${uid}-${partner}`}><path d={paths[partner]} pathLength="100" fill="none" stroke="white" strokeWidth="8" strokeDasharray={`${progress * 100} 100`} /></mask>)}</defs>
        {partners.map(({ partner, progress }) => <g key={partner}><path d={paths[partner]} pathLength="100" className="couple-plan-path-track" />{progress != null && <path d={paths[partner]} pathLength="100" className={`couple-plan-path-${partner}`} mask={`url(#${uid}-${partner})`} />}</g>)}
      </svg>
      {partners.map(({ partner, progress }) => <div className={`couple-plan-avatar couple-plan-avatar-${partner}`} key={partner}><MascotHero look="light" variant="pool" scope={partner} level={progress ?? 0.5} spentPct={null} size={72} remember={false} /></div>)}
      <div className="couple-plan-center"><span>Joint plan</span><strong>{overview.jointPlan > 0 ? fmt(Math.round(overview.jointPlan)) : "No plan"}</strong>{overview.jointPlan > 0 && <small>MAD</small>}</div>
    </div>
    <div className="sr-only">{overview.jointPlan > 0 ? `Joint plan: ${fmt(overview.jointPlan)} MAD in assigned categories.` : "No joint category plan for this month."} {overview.partners.anas.confirmed ? "Curves show each partner’s contribution toward their agreed target." : "No confirmed contribution agreement; the curves do not show progress."}</div>
    {!overview.partners.anas.confirmed && <p className="couple-plan-estimate">No confirmed contribution agreement</p>}
    <div className="couple-plan-partners" aria-label="Partner contributions">
      {partners.map(({ partner, name, due, repayment, confirmed, progress }) => {
        const description = `${name}: ${confirmed ? "contribution due" : "estimated contribution needed"} ${fmt(due)} MAD${repayment > 0 ? `; ${fmt(repayment)} MAD owed to Couple separately` : ""}${progress != null ? `; ${Math.round(progress * 100)} percent of agreed target contributed` : ""}${onOpenPartner ? ". Open contributions" : ""}`;
        return <button type="button" className="couple-plan-partner" key={partner} onClick={() => onOpenPartner?.(partner)} disabled={!onOpenPartner} aria-label={description}><strong>{name}</strong><span><Money value={due} currency /> {confirmed ? "due" : "estimated"}</span>{repayment > 0 && <span><Money value={repayment} currency /> owed to Couple</span>}</button>;
      })}
    </div>
  </div>;
}
