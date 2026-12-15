import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { AppTab, BudgetScope } from "./app-types";
import { LiquidButton } from "./ui/LiquidGlass";
import { BottomNav } from "./BottomNav";
import { PlusIcon, SearchIcon, SettingsIcon, ShuffleIcon } from "./ui/icons";
import { GlobalBudgetScopePicker } from "./ui/ScopeChipBar";
import { SettingsScreen } from "./SettingsScreen";
import { useSettingsNavigation } from "./useSettingsNavigation";
import { lockModalBackground } from "./ui/modal-background";
import { ZakatSheet, type ZakatPaymentDraft } from "./ZakatSheet";
import { ZakatReminder } from "./ZakatReminder";
import { ZAKAT_OPEN_EVENT } from "./zakat-status";
import { useAppHaptics } from "./ui/useAppHaptics";
import { ProgressiveBlur, useScrollEdges } from "./ui/ProgressiveBlur";
import { BUDGET_SCOPE_LABELS } from "./app-utils";
import { Toast, type ToastMessage } from "./ui/Toast";
import "./desktop-dashboard.css";

export function AppShell({
  tab,
  onTabChange,
  onOpenAdd,
  onOpenManage,
  onCloseManage,
  manageOpen = false,
  budgetScope,
  onBudgetScopeChange,
  personalScope,
  scopeAttention,
  onBudgetSearch,
  onReflectSearch,
  onBudgetRebalance,
  theme = "light",
  onSelectTheme,
  toast,
  syncTimestamp,
  syncing,
  onSync,
  onRecordZakat,
  showAddButton = true,
  children,
}: {
  tab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onOpenAdd: () => void;
  onOpenManage?: () => void;
  onCloseManage?: () => void;
  manageOpen?: boolean;
  budgetScope: BudgetScope;
  onBudgetScopeChange: (scope: BudgetScope) => void;
  personalScope: Exclude<BudgetScope, "joint">;
  /** Per scope, what needs acting on now: a dot on the scope picker. */
  scopeAttention?: Partial<Record<BudgetScope, string>>;
  onBudgetSearch?: () => void;
  onReflectSearch?: () => void;
  onBudgetRebalance?: () => void;
  theme?: "system" | "light" | "dark";
  onSelectTheme?: (theme: "system" | "light" | "dark") => void;
  toast?: ToastMessage | string | null;
  syncTimestamp?: string | null;
  syncing?: boolean;
  onSync?: () => void;
  /** Opens the expense form prefilled for a zakat payment. */
  onRecordZakat?: (draft: ZakatPaymentDraft) => void;
  showAddButton?: boolean;
  children?: ReactNode;
}) {
  const { haptic } = useAppHaptics();
  const settings = useSettingsNavigation();
  const settingsOpen = settings.view !== null;
  const rootRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (settingsOpen && rootRef.current) return lockModalBackground(rootRef.current);
  }, [settingsOpen]);
  const settingsOpener = useRef<HTMLElement | null>(null);
  const settingsWasOpen = useRef(false);
  const settingsOwnsAccounts = useRef(false);
  const accountsWasOpen = useRef(false);
  const openSettings = (opener: HTMLElement) => {
    settingsOpener.current = opener;
    settings.open("settings");
  };
  useLayoutEffect(() => {
    if (!settingsOpen && settingsWasOpen.current) {
      const gear = settingsOpener.current?.isConnected ? settingsOpener.current : Array.from(document.querySelectorAll<HTMLElement>(".settings-gear")).find(element => element.getClientRects().length > 0);
      gear?.focus({ preventScroll: true });
    }
    settingsWasOpen.current = settingsOpen;
  }, [settingsOpen]);
  useEffect(() => {
    if (settings.view === "accounts") {
      if (!settingsOwnsAccounts.current) {
        settingsOwnsAccounts.current = true;
        onOpenManage?.();
      } else if (accountsWasOpen.current && !manageOpen) {
        settings.back();
      }
    } else if (settingsOwnsAccounts.current) {
      settingsOwnsAccounts.current = false;
      onCloseManage?.();
    }
    accountsWasOpen.current = manageOpen;
  }, [settings.view, settings.back, manageOpen, onOpenManage, onCloseManage]);
  const [zakatOpen, setZakatOpen] = useState(false);
  const [zakatStatusVersion, setZakatStatusVersion] = useState(0);
  // The Bills zakat row opens the zakat screen from inside its own sheet.
  useEffect(() => {
    const open = () => setZakatOpen(true);
    window.addEventListener(ZAKAT_OPEN_EVENT, open);
    return () => window.removeEventListener(ZAKAT_OPEN_EVENT, open);
  }, []);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("glassLab")) return;
    url.searchParams.delete("glassLab");
    const hash = new URLSearchParams(url.hash.slice(1));
    if (hash.has("glass")) { hash.delete("glass"); url.hash = hash.toString(); }
    window.history.replaceState(window.history.state, "", url);
    try { localStorage.removeItem("finance-glass-preview-v1"); } catch { /* Storage may be unavailable. */ }
  }, []);
  useEffect(() => {
    if (!onOpenManage) return;
    const openAccounts = () => settings.open("accounts");
    const url = new URL(window.location.href);
    if (url.searchParams.get("check") === "balance") {
      url.searchParams.delete("check");
      window.history.replaceState(window.history.state, "", url);
      openAccounts();
    }
    const message = (event: MessageEvent) => {
      if (event.data?.type === "finance-weekly-balance-open") openAccounts();
    };
    navigator.serviceWorker?.addEventListener("message", message);
    return () => navigator.serviceWorker?.removeEventListener("message", message);
  }, [onOpenManage, settings.open]);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [contentEl, setContentEl] = useState<HTMLDivElement | null>(null);
  const setContent = useCallback((node: HTMLDivElement | null) => {
    contentRef.current = node;
    setContentEl(node);
  }, []);
  const { below: contentBelow } = useScrollEdges(contentEl);
  const scrollPositions = useRef<Partial<Record<AppTab, number>>>({});
  const activeScrollTab = useRef(tab);
  const [scrolled, setScrolled] = useState(false);
  const measureScroll = useCallback(() => {
    const top = window.matchMedia("(min-width: 900px)").matches ? window.scrollY : contentRef.current?.scrollTop ?? 0;
    scrollPositions.current[activeScrollTab.current] = top;
    setScrolled(top > 1);
  }, []);
  useEffect(() => {
    contentEl?.addEventListener("scroll", measureScroll, { passive: true });
    window.addEventListener("scroll", measureScroll, { passive: true });
    measureScroll();
    return () => {
      contentEl?.removeEventListener("scroll", measureScroll);
      window.removeEventListener("scroll", measureScroll);
    };
  }, [contentEl, measureScroll]);
  useEffect(() => {
    const root = document.documentElement;
    const useKeyboardModality = (event: KeyboardEvent) => {
      if (event.key === "Tab") root.dataset.inputModality = "keyboard";
    };
    const usePointerModality = () => {
      root.dataset.inputModality = "pointer";
    };
    window.addEventListener("keydown", useKeyboardModality, true);
    window.addEventListener("pointerdown", usePointerModality, true);
    return () => {
      window.removeEventListener("keydown", useKeyboardModality, true);
      window.removeEventListener("pointerdown", usePointerModality, true);
      delete root.dataset.inputModality;
    };
  }, []);

  useLayoutEffect(() => {
    if (activeScrollTab.current === tab) return;
    activeScrollTab.current = tab;
    const top = scrollPositions.current[tab] ?? 0;
    // Restore before paint, once. Don't run a second scroll on the next frame.
    if (window.matchMedia("(min-width: 900px)").matches) window.scrollTo({ top, behavior: "instant" });
    else if (contentRef.current) contentRef.current.scrollTop = top;
    measureScroll();
  }, [tab, measureScroll]);

  return (
    <div ref={rootRef} className="app-shell-root" style={{ height: "100dvh", position: "relative" }}>
      <div
        ref={setContent}
        id="app-root-shell"
        className="app-content"
        style={{ height: "100%", overflowY: "auto", overflowAnchor: "none", position: "relative" }}
      >
        <header className="app-header" style={headerStyle}>
          <h1 className="desktop-page-title">{BUDGET_SCOPE_LABELS[budgetScope]} {tab === "home" ? "overview" : tab === "budget" ? "budget" : "activity"}</h1>
          {/* Content scrolling up melts into the header instead of cutting off at its edge. */}
          <ProgressiveBlur position="top" height={32} maxBlur={6} tint="var(--bg)" visible={scrolled} style={{ top: "100%", zIndex: -1 }} />
          <GlobalBudgetScopePicker value={budgetScope} onChange={onBudgetScopeChange} personalScope={personalScope} attention={scopeAttention} />
          <div className="app-header-actions">
            {tab === "budget" && onBudgetSearch && <LiquidButton className="app-top-action" type="button" onClick={onBudgetSearch} aria-label="Search categories" style={menuButtonStyle}>
              <SearchIcon size={20} />
            </LiquidButton>}
            {tab === "history" && onReflectSearch && <LiquidButton className="app-top-action" type="button" onClick={onReflectSearch} aria-label="Search activity" style={menuButtonStyle}>
              <SearchIcon size={20} />
            </LiquidButton>}
            {onSelectTheme && <LiquidButton className="app-top-action settings-gear" type="button" onClick={event => openSettings(event.currentTarget)} aria-label="Settings" style={menuButtonStyle}>
              <SettingsIcon size={20} />
            </LiquidButton>}
          </div>
        </header>
        {tab === "home" && <ZakatReminder onOpen={() => setZakatOpen(true)} refreshKey={zakatStatusVersion} />}
        {children}
      </div>

      {/* Content fades out behind the floating nav instead of running into the screen edge. */}
      <ProgressiveBlur
        className="app-nav-blur"
        position="bottom"
        height="calc(96px + env(safe-area-inset-bottom, 0px))"
        fade={72}
        maxBlur={10}
        tint="color-mix(in srgb, var(--bg) 88%, transparent)"
        visible={contentBelow}
        style={{ zIndex: 55 }}
      />

      <div className="app-nav-wrap">
        <BottomNav tab={tab} onTabChange={next => { if (next !== tab) measureScroll(); onTabChange(next); }} onMobileAdd={showAddButton ? () => { haptic("light"); onOpenAdd(); } : undefined} desktopPrimaryAction={showAddButton && <LiquidButton type="button" className="desktop-nav-action desktop-nav-add" onClick={event => { event.currentTarget.focus(); haptic("light"); onOpenAdd(); }} aria-label="Add transaction"><PlusIcon size={20} /><span>Add transaction</span></LiquidButton>} desktopActions={<>
          {tab !== "home" && <LiquidButton type="button" className="desktop-nav-action" onClick={tab === "budget" ? onBudgetSearch : onReflectSearch} aria-label={tab === "budget" ? "Search categories" : "Search activity"}><SearchIcon size={20} /><span>{tab === "budget" ? "Search categories" : "Search activity"}</span></LiquidButton>}
          {onBudgetRebalance && <LiquidButton type="button" className="desktop-nav-action" onClick={onBudgetRebalance} aria-label="Rebalance"><ShuffleIcon size={20} /><span>Rebalance</span></LiquidButton>}
          {onSelectTheme && <LiquidButton type="button" className="desktop-nav-action settings-gear" onClick={event => openSettings(event.currentTarget)} aria-label="Settings"><SettingsIcon size={20} /><span>Settings</span></LiquidButton>}
        </>} />
      </div>

      {settingsOpen && onSelectTheme && (
        <SettingsScreen
          covered={settings.view !== "settings"}
          onBack={() => settings.back()}
          syncTimestamp={syncTimestamp}
          syncing={syncing}
          onSync={onSync}
          theme={theme}
          onSelectTheme={onSelectTheme}
          onOpenAccounts={onOpenManage ? () => settings.open("accounts") : undefined}
          onOpenZakat={() => settings.open("zakat")}
        />
      )}
      <ZakatSheet open={zakatOpen || settings.view === "zakat"} lockBackground={settings.view === "zakat"}
        onClose={() => settings.view === "zakat" ? settings.back() : setZakatOpen(false)}
        onRecordPayment={onRecordZakat ? draft => {
          if (settings.view === "zakat") settings.back(true);
          onRecordZakat(draft);
        } : undefined}
        onStatusChange={() => setZakatStatusVersion(v => v + 1)} />

      <Toast toast={toast} />
    </div>
  );
}

const menuButtonStyle = {
  width: 44,
  height: 44,
  borderRadius: "50%",
  border: 0,
  color: "var(--text2)",
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
};

// Responsive column ownership lives in CSS; mobile scope left, actions right.
const headerStyle = {
  display: "grid",
  alignItems: "center",
  gap: 8,
  marginBottom: 0,
};
