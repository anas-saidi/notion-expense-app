"use client";

import "./screen-hero.css";
import "../couple-plan-hero.css";
import { MascotHero } from "../mascot/MascotHero";
import { CardHeader } from "./CardHeader";
import "./loading-layout.css";
import { ChartPieIcon, HomeIcon, PlusIcon, SettingsIcon, SlidersIcon } from "./icons";
import { SCREEN_HERO_CHART_HEIGHT } from "./hero-tokens";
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

/** Shared placeholder for an unknown primary amount; keep the metric row's height. */
export function AmountSkeleton() {
  return <Skeleton style={{ width: 180, maxWidth: "60vw", height: ".75em", borderRadius: 12 }} />;
}

/** Shared chart geometry, without inventing a line or values that look like data. */
export function ActivityChartSkeleton() {
  return <SkeletonRegion label="Loading activity chart" style={{ height: SCREEN_HERO_CHART_HEIGHT }}>
    <div className="loading-axis-legend"><Skeleton style={{ width: 77, height: 12 }} /><Skeleton style={{ width: 83, height: 12 }} /></div>
    <div className="loading-chart-axes" aria-hidden="true" />
  </SkeletonRegion>;
}

export function SpendingRowsSkeleton() {
  return <SkeletonRegion label="Loading spending by category">
    {[0, 1, 2, 3].map((index) => <div className="loading-category-row" key={index}>
      <Skeleton style={{ width: 32, height: 32, borderRadius: 12 }} />
      <div><Skeleton style={{ width: index % 2 ? "46%" : "62%" }} /><Skeleton style={{ width: "100%", height: 4 }} /></div>
      <Skeleton style={{ width: 52, height: 13 }} />
    </div>)}
  </SkeletonRegion>;
}

/** The actual Joint hero frame, before we can safely show any balances or progress. */
export function CouplePlanSkeleton() {
  return <SkeletonRegion label="Loading joint plan">
    <div className="couple-plan-hero couple-loading" aria-hidden="true">
      <div className="couple-plan-hero-visual">
        <div className="couple-plan-avatar couple-plan-avatar-anas"><MascotHero look="light" variant="pool" scope="anas" level={0} spentPct={null} size={72} remember={false} pending /></div>
        <div className="couple-plan-avatar couple-plan-avatar-salma"><MascotHero look="light" variant="pool" scope="salma" level={0} spentPct={null} size={72} remember={false} pending /></div>
        <div className="couple-plan-center">
          <span>Joint plan</span>
          <Skeleton style={{ width: 72, height: 24, marginBlock: 4 }} />
          <Skeleton style={{ width: 32, height: 8 }} />
        </div>
      </div>
      <div className="couple-plan-partners">
        {["Anas", "Salma"].map(name => <div className="couple-loading-partner" key={name}>
          <strong>{name}</strong><Skeleton style={{ width: "min(76px, 100%)", height: 12 }} />
        </div>)}
      </div>
    </div>
  </SkeletonRegion>;
}

export function BillsRowsSkeleton({count = 2}: {count?: number} = {}) {
  return <SkeletonRegion label="Loading due bills">
    {Array.from({length: count}, (_, i) => <div key={i} className="loading-due-row" aria-hidden="true">
      <Skeleton style={{ width: 44, height: 56 }} />
      <div className="loading-row-copy"><Skeleton style={{ width: "62%" }} /><Skeleton style={{ width: "42%", height: 8 }} /></div>
      <Skeleton style={{ width: 48, height: 12 }} />
    </div>)}
  </SkeletonRegion>;
}

export function ActivityRowsSkeleton({label = "Loading transaction history"}: {label?: string} = {}) {
  return <SkeletonRegion label={label}>
    <Skeleton style={{ width: 64, height: 12, marginBlockEnd: 8 }} />
    <SkeletonRows count={2} />
  </SkeletonRegion>;
}

/** Dynamic Reflect fallback uses the same selected view, not a generic mascot. */
export function ScreenLoadingSkeleton({ view = "spending" }: { view?: "spending" | "activity" }) {
  return <div className="screen-layout screen-nav-clearance loading-layout" data-loading-view={view}>
    <SkeletonRegion label="Loading Reflect">
      <div className="reflect-view-list loading-reflect-tabs" aria-hidden="true">
        <span className="reflect-view-tab" aria-selected={view === "spending"}>Spending</span>
        <span className="reflect-view-tab" aria-selected={view === "activity"}>Activity</span>
      </div>
      <div className="screen-overview loading-reflect-overview">
        {view === "activity" ? <ActivityChartSkeleton /> : <div className="loading-finance-metric"><span className="loading-finance-label">Spent</span><AmountSkeleton /></div>}
        <div className="loading-reflect-summary"><Skeleton style={{ width: "min(64%, 230px)", height: 16, marginInline: "auto" }} /></div>
        <div className="loading-reflect-toolbar"><Skeleton style={{ width: 113, height: 44, borderRadius: 24 }} />{view === "spending" && <Skeleton style={{ width: 44, height: 44, borderRadius: "50%" }} />}</div>
      </div>
      {view === "activity" ? <><div className="loading-activity-toolbar" aria-hidden="true"><span>Transactions</span><Skeleton style={{ width: 72, height: 16 }} /></div><ActivityRowsSkeleton /></> : <SpendingRowsSkeleton />}
    </SkeletonRegion>
  </div>;
}

export function AppLoadingSkeleton({ recovery, scope = "joint" }: { recovery?: ReactNode; scope?: "joint" | "anas" | "salma" } = {}) {
  return <div className="app-shell-root app-startup loading-layout" style={{ minHeight: "100dvh", background: "var(--bg)" }}>
    <div className="app-content">
      {recovery}
      <SkeletonRegion label="Loading your finances">
        <div className="app-header loading-app-header" aria-hidden="true">
          <div className="loading-scope-icons"><Skeleton style={{ width: 22, height: 22, borderRadius: 8 }} /><Skeleton style={{ width: 22, height: 22, borderRadius: "50%" }} /></div>
          <span className="loading-settings"><SettingsIcon size={20} /></span>
        </div>
        <div className="screen-layout loading-home">
          {scope === "joint" ? <>
            <div className="loading-joint-overview"><CouplePlanSkeleton /></div>
            <div className="loading-account" aria-hidden="true">
              <Skeleton style={{ width: 32, height: 32 }} />
              <div className="loading-row-copy"><Skeleton style={{ width: "80%", maxWidth: 96 }} /><Skeleton style={{ width: "60%", height: 8 }} /></div>
              <Skeleton style={{ width: 64, height: 16 }} />
            </div>
          </> : <div className="app-startup-overview" aria-hidden="true">
            <span className="screen-hero-label">Remaining, including savings</span>
            <AmountSkeleton />
            <Skeleton style={{ width: "min(64%, 230px)", height: 16 }} />
          </div>}
          <section className="loading-home-section">
            <CardHeader title="Due bills" action={<Skeleton style={{ width: 56, height: 12 }} />} />
            <BillsRowsSkeleton count={2} />
          </section>
          <section className="loading-home-section">
            <CardHeader title="Recent activity" action={<Skeleton style={{ width: 64, height: 12 }} />} />
            <ActivityRowsSkeleton />
          </section>
        </div>
      </SkeletonRegion>
    </div>
    <div className="loading-startup-dock" aria-hidden="true"><span><HomeIcon size={24} /></span><span><SlidersIcon size={24} /></span><span><ChartPieIcon size={24} /></span><span><PlusIcon size={24} /></span></div>
  </div>;
}
