"use client";

import "./summary.css";
import { createContext, Fragment, useContext, type CSSProperties, type ReactNode } from "react";

/**
 * The app's narrative summary (design.md, "Summary sentence"): connecting words use readable secondary text;
 * actions and exceptions carry the strongest emphasis. The tappable fact is the problem to resolve ("516 off"), not its name.
 */
const ReadOnlySummary = createContext(false);

export function Summary({ children, style, className = "", readOnly = false }: { children: ReactNode; style?: CSSProperties; className?: string; readOnly?: boolean }) {
  return <ReadOnlySummary.Provider value={readOnly}><p className={`summary ${className}`.trim()} style={style}>{children}</p></ReadOnlySummary.Provider>;
}

/** `tone` colours a number or state only: danger = already wrong, warning = needs attention soon, success = good news. */
export function Fact({ icon, onClick, label, tone, children }: { icon?: ReactNode; onClick?: () => void; label?: string; tone?: "danger" | "warning" | "success"; children: ReactNode }) {
  const body = <>{icon && <span className="summary-fact-icon" aria-hidden="true">{icon}</span>}{children}</>;
  const readOnly = useContext(ReadOnlySummary);
  return onClick && !readOnly
    ? <button type="button" className="summary-fact" data-action data-tone={tone} onClick={onClick} aria-label={label}>{body}</button>
    : <strong className="summary-fact" data-tone={tone}>{body}</strong>;
}

/** "a", "a and b", "a, b and c" */
export function joinClauses(clauses: ReactNode[]): ReactNode {
  return clauses.map((clause, index) => <Fragment key={index}>
    {index === 0 ? "" : index === clauses.length - 1 ? " and " : ", "}{clause}
  </Fragment>);
}
