"use client";
import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import type { AppTab } from "./app-types";
import { HomeIcon, SlidersIcon, ChartPieIcon, PlusIcon, WalletIcon } from "./ui/icons";
import { LiquidButton, LiquidSurface } from "./ui/LiquidGlass";
import { useMobileGlass } from "./ui/useMobileGlass";
import { useAppHaptics } from "./ui/useAppHaptics";

type BottomNavProps = {
  tab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onMobileAdd?: () => void;
  desktopPrimaryAction?: ReactNode;
  desktopActions?: ReactNode;
};

export function BottomNav({ tab, onTabChange, onMobileAdd, desktopPrimaryAction, desktopActions }: BottomNavProps) {
  const { haptic } = useAppHaptics();
  const material = useMobileGlass();
  const [pendingTab, setPendingTab] = useState<AppTab | null>(null);
  const selectedTab = pendingTab ?? tab;
  const scheduledMobileSwitch = useRef<number | null>(null);
  const desiredTab = useRef(tab);

  useLayoutEffect(() => {
    if (scheduledMobileSwitch.current === null) desiredTab.current = tab;
  }, [tab]);

  useLayoutEffect(() => () => {
    if (scheduledMobileSwitch.current !== null) cancelAnimationFrame(scheduledMobileSwitch.current);
  }, []);
  const items: { key: AppTab; label: string }[] = [
    { key: "home", label: "Home" },
    { key: "budget", label: "Budget" },
    { key: "history", label: "Reflect" },
  ];

  useLayoutEffect(() => {
    const media = window.matchMedia("(max-width: 899px)");
    const syncLabels = () => {
      for (const { key } of items) document.getElementById(`panel-${key}`)?.setAttribute("aria-labelledby", `${media.matches ? "phone-tab" : "tab"}-${key}`);
    };
    syncLabels();
    media.addEventListener("change", syncLabels);
    return () => media.removeEventListener("change", syncLabels);
  }, [tab]); // Re-label the active panel when first visited.

  function selectTab(value: AppTab) {
    if (value === desiredTab.current) return;
    desiredTab.current = value;
    if (scheduledMobileSwitch.current !== null) cancelAnimationFrame(scheduledMobileSwitch.current);
    setPendingTab(value);
    // Commit feedback in the dock without rendering the destination. Two frames
    // give the pending selection a paint before the heavier screen update.
    scheduledMobileSwitch.current = requestAnimationFrame(() => {
      scheduledMobileSwitch.current = requestAnimationFrame(() => {
        scheduledMobileSwitch.current = null;
        onTabChange(value);
        setPendingTab(null);
      });
    });
    haptic("selection");
  }

  function moveMobileTab(event: KeyboardEvent<HTMLDivElement>) {
    const i = items.findIndex(item => item.key === selectedTab);
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
      : ["ArrowRight", "ArrowDown"].includes(event.key) ? (i + 1) % items.length
      : ["ArrowLeft", "ArrowUp"].includes(event.key) ? (i + items.length - 1) % items.length : -1;
    if (next < 0) return;
    event.preventDefault();
    selectTab(items[next].key);
    event.currentTarget.querySelector<HTMLButtonElement>(`#phone-tab-${items[next].key}`)?.focus();
  }

  const tabIcon = (key: AppTab) => <span aria-hidden="true">{key === "home" ? <HomeIcon size={24} />
    : key === "budget" ? <SlidersIcon size={24} /> : <ChartPieIcon size={24} />}</span>;

  return (
    <nav aria-label="App navigation" className="app-nav" data-mobile-add={onMobileAdd ? "" : undefined}>
      <div className="phone-nav-glass finance-mobile-glass"
        data-theme={material === "solid" ? undefined : material} data-finance-glass={material === "solid" ? "solid" : "glisse"}>
        {material !== "solid" && <LiquidSurface variant="regular" className="finance-dock-material" data-glisse-refraction="off" aria-hidden="true" />}
        <div className="finance-mobile-tabs" role="tablist" aria-label="Main screens" onKeyDown={moveMobileTab}>
          {material !== "solid" && <span className="finance-tab-indicator" aria-hidden="true"
            style={{ "--dock-index": items.findIndex(item => item.key === selectedTab) } as CSSProperties} />}
          {items.map(({ key, label }) => (
            <button key={key} id={`phone-tab-${key}`} type="button" role="tab" aria-label={label}
              aria-controls={`panel-${key}`} aria-selected={selectedTab === key} tabIndex={selectedTab === key ? 0 : -1}
              onClick={() => selectTab(key)}>{tabIcon(key)}</button>
          ))}
        </div>
        {onMobileAdd && (
          <button type="button" className="finance-dock-add" aria-label="Add transaction" onClick={event => {
            // Safari does not focus buttons on tap; the sheet needs this opener when it closes.
            event.currentTarget.focus({ preventScroll: true });
            onMobileAdd();
          }}>
            <PlusIcon size={24} strokeWidth={2.5} aria-hidden="true" />
          </button>
        )}
      </div>
      <span className="desktop-nav-brand" role="img" aria-label="Couple Finance" title="Couple Finance"><WalletIcon size={24} /></span>
      {desktopPrimaryAction && <div className="desktop-nav-primary" role="group" aria-label="Add transaction">{desktopPrimaryAction}</div>}
      <div className="app-nav-inner desktop-glass-nav" role="tablist" aria-label="Main screens"
        onKeyDown={event => {
          const current = items.findIndex(item => item.key === tab);
          const next = event.key === "ArrowRight" || event.key === "ArrowDown" ? (current + 1) % items.length : event.key === "ArrowLeft" || event.key === "ArrowUp" ? (current + items.length - 1) % items.length : event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : -1;
          if (next < 0) return;
          event.preventDefault();
          if (tab !== items[next].key) haptic("selection");
          onTabChange(items[next].key);
          event.currentTarget.querySelector<HTMLButtonElement>(`#tab-${items[next].key}`)?.focus();
        }}>
        <LiquidSurface className="desktop-nav-material" aria-hidden="true" />
        {items.map((item) => {
          const activeColor = "var(--accent-foreground)";

          return (
            <LiquidButton
              key={item.key}
              id={`tab-${item.key}`}
              role="tab"
              aria-selected={tab === item.key}
              tabIndex={tab === item.key ? 0 : -1}
              aria-controls={`panel-${item.key}`}
              aria-label={item.label}
              onClick={() => {
                if (tab !== item.key) haptic("selection");
                onTabChange(item.key);
              }}
              className="app-nav-btn"
              style={{ color: tab === item.key ? activeColor : "var(--muted)" }}
            >
              {item.key === "home" && <HomeIcon size={20} strokeWidth={tab === "home" ? 2.5 : 2} />}
              {item.key === "budget" && <SlidersIcon size={20} strokeWidth={tab === "budget" ? 2.5 : 2} />}
              {item.key === "history" && <ChartPieIcon size={20} strokeWidth={tab === "history" ? 2.5 : 2} />}

              <span className="nav-label">{item.label}</span>
            </LiquidButton>
          );
        })}
      </div>
      <div className="desktop-nav-actions" role="group" aria-label="Actions">{desktopActions}</div>
    </nav>
  );
}
