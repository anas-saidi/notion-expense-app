"use client";

import "./screen-hero.css";
import { SCREEN_HERO_MASCOT_SIZE } from "./hero-tokens";
import { createContext, useContext, type CSSProperties, type ReactNode } from "react";

/** One visual treatment for pending content; decorative shapes stay out of the accessibility tree. */
export function Skeleton({ style, blob = false }: { style?: CSSProperties; blob?: boolean }) {
  return <span aria-hidden="true" className={blob ? "skeleton skeleton--blob" : "skeleton"} style={{ display: "block", height: 14, width: "100%", ...style }} />;
}

const InsideRegion = createContext(false);

/** One status region per loading area; a region inside another one renders as a plain wrapper, so it is announced once. */
export function SkeletonRegion({ label, children, style }: { label: string; children: ReactNode; style?: CSSProperties }) {
  const nested = useContext(InsideRegion);
  if (nested) return <div style={style}>{children}</div>;
  return <InsideRegion.Provider value={true}><div role="status" aria-label={label} aria-busy="true" style={style}>{children}</div></InsideRegion.Provider>;
}

/**
 * The hero while a screen loads: a faint, shapeless light in both partner colours where the mascot's
 * light will be (design.md, Light), never a grey glass-jar blob that the light then replaces.
 */
export function HeroSkeleton({ label = "Loading monthly details", size = SCREEN_HERO_MASCOT_SIZE }: { label?: string; size?: number }) {
  return <SkeletonRegion label={label} style={{ minHeight: size, display: "grid", placeItems: "center" }}>
    <span aria-hidden="true" style={{
      display: "block", width: size * 0.8, height: size * 0.8, borderRadius: "50%", opacity: 0.35, filter: `blur(${Math.round(size * 0.1)}px)`,
      background: "radial-gradient(circle at 38% 55%, var(--partner-husband) 0 30%, transparent 62%), radial-gradient(circle at 62% 55%, var(--partner-wife) 0 30%, transparent 62%)",
    }} />
  </SkeletonRegion>;
}

/**
 * Rows shaped like TransactionRow (icon, title over subtitle, amount over date). One status region of its own:
 * never wrap it in another SkeletonRegion. `iconSize` 44 or 60 matches plan and budget category rows.
 */
export function SkeletonRows({ label = "Loading activity", count = 3, iconSize = 24 }: { label?: string; count?: number; iconSize?: number }) {
  return <SkeletonRegion label={label}>
    {/* Each row keeps TransactionRow's 64px minimum, so loaded rows replace it without a shift. */}
    {Array.from({ length: count }, (_, index) => <div key={index} style={{ boxSizing: "border-box", minHeight: 64, display: "flex", alignItems: "center", gap: 12, padding: "12px 0" }}>
      <Skeleton style={{ width: iconSize, height: iconSize, borderRadius: iconSize > 32 ? 18 : 6, flexShrink: 0 }} />
      <div style={{ flex: 1, display: "grid", gap: 8, minWidth: 0 }}>
        <Skeleton style={{ width: `${index % 2 ? 48 : 60}%`, height: 13 }} />
        <Skeleton style={{ width: "32%", height: 10 }} />
      </div>
      <div style={{ display: "grid", gap: 8, justifyItems: "end" }}>
        <Skeleton style={{ width: 60, height: 13 }} />
        <Skeleton style={{ width: 36, height: 10 }} />
      </div>
    </div>)}
  </SkeletonRegion>;
}

/** Shared shimmer for an unknown primary amount; keep the metric row's height. */
export function AmountSkeleton() {
  return <Skeleton style={{ width: 180, maxWidth: "60vw", height: ".75em", borderRadius: 12 }} />;
}

/** Reserves the same mascot, metric, summary and toolbar regions as loaded screens. */
export function ScreenLoadingSkeleton({ label = "Loading screen", toolbar = true }: { label?: string; toolbar?: boolean }) {
  return <SkeletonRegion label={label} style={{ display: "grid", gap: 24 }}>
    <div className="screen-overview">
      <div className="screen-hero" style={{ "--hero-mascot-size": `${SCREEN_HERO_MASCOT_SIZE}px` } as CSSProperties}>
        <div className="screen-hero-mascot"><HeroSkeleton /></div>
        <div className="screen-hero-metric">
          <div className="screen-hero-label"><Skeleton style={{ width: 64, height: 20 }} /></div>
          <div className="screen-hero-value"><AmountSkeleton /></div>
        </div>
        <div className="screen-hero-summary"><Skeleton style={{ width: "70%", height: "1.4em" }} /></div>
      </div>
      {toolbar && <div className="screen-toolbar"><Skeleton style={{ width: 120, height: 44, borderRadius: 24 }} /></div>}
    </div>
    <SkeletonRows count={4} />
  </SkeletonRegion>;
}

export function AppLoadingSkeleton({ recovery }: { recovery?: ReactNode } = {}) {
  return <div className="app-shell-root app-startup" style={{ minHeight: "100dvh", background: "var(--bg)" }}>
    <div className="app-content">
      {recovery}
      <SkeletonRegion label="Loading your finances">
        <div className="app-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Skeleton style={{ width: 138, height: 44, borderRadius: 24 }} />
          <Skeleton style={{ width: 44, height: 44, borderRadius: "50%" }} />
        </div>
        {/* Home no longer has a large mascot in its overview. Match its compact
            amount and first rows instead of briefly showing the retired hero. */}
        <div className="app-startup-overview" aria-hidden="true">
          <Skeleton style={{ width: 108, height: 16 }} />
          <AmountSkeleton />
          <Skeleton style={{ width: "min(64%, 230px)", height: 15 }} />
        </div>
        <SkeletonRows count={3} />
      </SkeletonRegion>
    </div>
  </div>;
}
