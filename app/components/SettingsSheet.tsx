"use client";
import { SheetCloseButton } from "./ui/SheetCloseButton";
import { useEffect, useState } from "react";
import { Button } from "./ui/Button";
import "./sheet-components.css";
import { SheetHeader } from "./ui/SheetLayout";
import { SingleSelectMenu } from "./ui/SingleSelectMenu";
import { BottomSheet } from "./ui/BottomSheet";
import { ChevronRightIcon } from "./ui/icons";
type Theme = "system" | "light" | "dark";
const themes = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;
export function SettingsSheet({ open, onClose, theme, onSelectTheme, onOpenAccounts, onOpenZakat, syncTimestamp, syncing = false, onSync }: { open: boolean; onClose: () => void; theme: Theme; onSelectTheme: (theme: Theme) => void; onOpenAccounts?: () => void; onOpenZakat?: () => void; syncTimestamp?: string | null; syncing?: boolean; onSync?: () => void }) {
  const [companion, setCompanion] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch("/api/companion", { cache: "no-store", signal: controller.signal })
      .then(async response => setCompanion(response.ok && (await response.json()).enabled === true))
      .catch(() => {});
    return () => controller.abort();
  }, [open]);
  return <BottomSheet open={open} onClose={onClose} label="Settings" size="standard" detent="content" layered lockBackground draggable="handle">
    <div className="sheet-body" style={sheetContentStyle}>
      <SheetHeader style={headerStyle}>
        <h2 style={titleStyle}>Settings</h2>
        <SheetCloseButton aria-label="Close settings" onClick={onClose} />
      </SheetHeader>
      <section aria-label="Preferences">
        <SingleSelectMenu rowLabel="Appearance" label="Appearance" value={theme} items={themes} onChange={onSelectTheme} />
        {onOpenAccounts && <button type="button" className="settings-navigation-row" onClick={onOpenAccounts}>
          Accounts <ChevronRightIcon size={16} aria-hidden="true" />
        </button>}
        {onOpenZakat && <button type="button" className="settings-navigation-row" onClick={onOpenZakat}>
          Zakat <ChevronRightIcon size={16} aria-hidden="true" />
        </button>}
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
  </BottomSheet>;
}

const sheetContentStyle = { padding: "16px 24px calc(24px + env(safe-area-inset-bottom, 0px))", display: "grid", gap: 12 } as const;
const headerStyle = { display: "flex", alignItems: "center", justifyContent: "space-between" } as const;
const titleStyle = { margin: 0, fontSize: 20, lineHeight: "24px", fontWeight: 600 } as const;
const settingRowStyle = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, minHeight: 48 } as const;
const rowLabelStyle = { fontSize: 15, lineHeight: "22px", color: "var(--text)" } as const;
