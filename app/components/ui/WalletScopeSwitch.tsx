"use client";
import type { BudgetScope } from "../app-types";
import { LightMascot } from "../grain/LightMascot";
import { PALETTES } from "../grain/palettes";
import "./wallet-scope-switch.css";

const name = {anas:"Anas",joint:"Joint",salma:"Salma"};
/** Labeled, compact scopes for sheet content; decorative faces carry no semantics. */
export function WalletScopeSwitch({ value, onChange, label, scopes, disabled }: {
  value: BudgetScope; onChange: (scope: BudgetScope) => void; label:string;
  scopes: BudgetScope[]; disabled?:boolean;
}) {
  const face = (scope:"anas"|"salma") => <LightMascot scope={scope} target={{scope,gap:0,mood:"happy",outline:"partner",fill:1}}
    level={1} size={21} spentPct={null} edge="soft" levelMode="core" rest="still" tone={PALETTES.partner[scope]} />;
  return <div className="wallet-scope-switch" role="group" aria-label={label}>
    {scopes.map(scope => <button type="button" key={scope} aria-pressed={value===scope} disabled={disabled} onClick={()=>onChange(scope)}>
      <span aria-hidden="true" data-joint={scope==="joint"||undefined}>{scope==="joint"?<>{face("anas")}{face("salma")}</>:face(scope)}</span>
      {name[scope]}
    </button>)}
  </div>;
}
