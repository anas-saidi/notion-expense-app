"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "./ui/Button";
import "./sheet-components.css";
import { SingleSelectMenu } from "./ui/SingleSelectMenu";
import { ChevronLeftIcon, ChevronRightIcon } from "./ui/icons";
import "./settings-screen.css";
import { WeeklyBalanceReminder } from "./WeeklyBalanceReminder";
import { lockModalBackground } from "./ui/modal-background";
type Theme = "system" | "light" | "dark";
const themes = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;
export function SettingsScreen({ covered, onBack, theme, onSelectTheme, onOpenAccounts, onOpenZakat, syncTimestamp, syncing = false, onSync }: { covered: boolean; onBack: () => void; theme: Theme; onSelectTheme: (theme: Theme) => void; onOpenAccounts?: () => void; onOpenZakat?: () => void; syncTimestamp?: string | null; syncing?: boolean; onSync?: () => void }) {
  const [companion, setCompanion] = useState(false);
  const surface = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (covered && surface.current) return lockModalBackground(surface.current);
  }, [covered]);
  const heading = useRef<HTMLHeadingElement>(null);
  const restore = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (covered) return;
    const node = restore.current?.isConnected ? restore.current : heading.current;
    node?.focus({ preventScroll: true });
  }, [covered]);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/companion", { cache: "no-store", signal: controller.signal })
      .then(async response => setCompanion(response.ok && (await response.json()).enabled === true))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return createPortal(<main ref={surface} className="settings-screen" aria-labelledby="settings-heading" onKeyDown={event => {
    if (event.key === "Escape" && !event.defaultPrevented && !event.currentTarget.querySelector('[aria-expanded="true"]')
      && !(event.target instanceof Element && event.target.closest("[data-picker-popover]"))) {
      event.preventDefault();
      onBack();
    }
  }}>
    <div className="settings-screen-inner">
      <header className="settings-screen-header">
        <Button variant="quiet" size="compact" className="settings-back" onClick={onBack} icon={<ChevronLeftIcon size={20} />}>Back</Button>
        <h1 id="settings-heading" tabIndex={-1} ref={heading}>Settings</h1>
      </header>
      <section aria-label="Preferences">
        <SingleSelectMenu rowLabel="Appearance" label="Appearance" value={theme} items={themes} onChange={onSelectTheme} />
        {onOpenAccounts && <button type="button" className="settings-navigation-row" onClick={event => { restore.current = event.currentTarget; event.currentTarget.focus({ preventScroll: true }); onOpenAccounts(); }}>
          Accounts <ChevronRightIcon size={16} aria-hidden="true" />
        </button>}
        {onOpenZakat && <button type="button" className="settings-navigation-row" onClick={event => { restore.current = event.currentTarget; event.currentTarget.focus({ preventScroll: true }); onOpenZakat(); }}>
          Zakat <ChevronRightIcon size={16} aria-hidden="true" />
        </button>}
        <WeeklyBalanceReminder open={!covered} />
        {companion && <a href="/companion" className="settings-navigation-row">iPhone setup <ChevronRightIcon size={16} aria-hidden="true" /></a>}
      </section>
      {onSync && <section aria-label="Data" style={settingRowStyle}>
        <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
          <span style={rowLabelStyle}>Notion sync</span>
          <span role="status" aria-live="polite" style={{ fontSize: 13, color: "var(--text2)" }}>
            {syncing ? "Syncing…" : syncTimestamp
              ? `Last synced ${new Date(syncTimestamp).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`
              : "Not synced yet"}
          </span>
        </div>
        <Button variant="quiet" size="compact" loading={syncing} loadingLabel="Syncing" onClick={onSync} style={{ flexShrink: 0, minHeight: 44 }}>Sync now</Button>
      </section>}
      <footer><a href="https://www.thiings.co/things" target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, fontSize: 12, color: "var(--text2)", textUnderlineOffset: 3 }}>Images by Thiings</a></footer>
    </div>
  </main>, document.body);
}

const settingRowStyle = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, minHeight: 48 } as const;
const rowLabelStyle = { fontSize: 15, lineHeight: "22px", color: "var(--text)" } as const;
