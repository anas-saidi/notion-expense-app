"use client";
import type { BudgetScope } from "../app-types";
import { LightMascot } from "../grain/LightMascot";
import { PALETTES } from "../grain/palettes";
import "./wallet-scope-switch.css";

const name = {anas:"Anas",joint:"Joint",salma:"Salma"};
function ScopeFace({ scope }: { scope: "anas" | "salma" }) {
  return <LightMascot scope={scope} target={{ scope, gap: 0, mood: "happy", outline: "partner", fill: 1 }}
    level={1} size={21} spentPct={null} edge="soft" levelMode="core" rest="still" tone={PALETTES.partner[scope]} />;
}

/** The same static scope art, either decorative beside a name or named on its own. */
export function WalletScopeAvatar({ scope, decorative = false }: { scope: BudgetScope; decorative?: boolean }) {
  return <span className="wallet-scope-avatar" data-joint={scope === "joint" || undefined}
    aria-hidden={decorative || undefined} role={decorative ? undefined : "img"}
    aria-label={decorative ? undefined : name[scope]} title={decorative ? undefined : name[scope]}>
    {scope === "joint" ? <><ScopeFace scope="anas" /><ScopeFace scope="salma" /></> : <ScopeFace scope={scope} />}
  </span>;
}

/** Labeled, compact scopes for sheet content; decorative faces carry no semantics. */
export function WalletScopeSwitch({ value, onChange, label, scopes, disabled }: {
  value: BudgetScope; onChange: (scope: BudgetScope) => void; label:string;
  scopes: BudgetScope[]; disabled?:boolean;
}) {
  return <div className="wallet-scope-switch" role="group" aria-label={label}>
    {scopes.map(scope => <button type="button" key={scope} aria-pressed={value===scope} disabled={disabled} onClick={()=>onChange(scope)}>
      <WalletScopeAvatar scope={scope} decorative />
      {name[scope]}
    </button>)}
  </div>;
}
