"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/Button";

type State = "loading" | "unavailable" | "install" | "unsupported" | "denied" | "off" | "on";
const route = "/api/weekly-balance-reminder";
async function device(action: "check" | "enable" | "disable", subscription: PushSubscription) {
  const r = await fetch(route, { method: "POST", headers: { "Content-Type":"application/json" }, body: JSON.stringify({ action, subscription: subscription.toJSON() }) });
  if (!r.ok) throw new Error();
  return (await r.json()) as { enabled: boolean };
}
function key(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g,"+").replace(/_/g,"/");
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length/4)*4,"=")), c => c.charCodeAt(0));
}
export function WeeklyBalanceReminder({ open }: { open: boolean }) {
  const [state,setState] = useState<State>("loading");
  const [working,setWorking] = useState(false);
  const [notice,setNotice] = useState("");
  const [publicKey,setPublicKey] = useState("");
  const ready = useRef<{ reg: ServiceWorkerRegistration; subscription: PushSubscription | null } | null>(null);
  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    setState("loading"); setNotice(""); ready.current = null;
    async function read() {
      try {
        const r = await fetch(route, { signal:abort.signal, cache:"no-store" });
        const setup = await r.json();
        if (abort.signal.aborted) return;
        if (!r.ok || !setup.available) { setState("unavailable"); return; }
        setPublicKey(setup.publicKey);
        const mobileApple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
          (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
        const standalone = matchMedia("(display-mode: standalone)").matches ||
          (navigator as Navigator & { standalone?:boolean }).standalone;
        if (mobileApple && !standalone) { setState("install"); return; }
        if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) { setState("unsupported"); return; }
        const found = await navigator.serviceWorker.getRegistration() || await navigator.serviceWorker.register("/sw.js");
        const reg = found.active ? found : await navigator.serviceWorker.ready;
        const subscription = await reg.pushManager.getSubscription();
        if (abort.signal.aborted) return;
        ready.current = { reg, subscription };
        const enabled = subscription && (await device("check",subscription)).enabled;
        if (!abort.signal.aborted) setState(enabled ? "on" : Notification.permission === "denied" ? "denied" : "off");
      } catch {
        if (!abort.signal.aborted) { setState("unavailable"); setNotice("Couldn’t load your reminder setting. Reopen Settings to retry."); }
      }
    }
    void read();
    return () => abort.abort();
  }, [open]);
  async function change() {
    const current = ready.current;
    if (working || !current) return;
    setWorking(true); setNotice("");
    try {
      const disabling = state === "on";
      let subscription = current.subscription;
      if (disabling && !subscription) { setState("off"); return; }
      // Invoke PushManager in the tap itself, before awaiting anything.
      if (!subscription) {
        subscription = await current.reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:key(publicKey) });
        current.subscription = subscription;
      }
      const result = await device(disabling ? "disable" : "enable", subscription);
      // This reminder's server row is independent of the browser subscription.
      setState(result.enabled ? "on" : "off");
    } catch (error) {
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        setState(Notification.permission === "denied" ? "denied" : "off");
      } else setNotice("Couldn’t change the reminder. Try again.");
    }
    finally { setWorking(false); }
  }
  if (state === "loading" || (state === "unavailable" && !notice)) return null;
  const detail = state === "install" ? "Add Finance to your Home Screen, then open it there to enable reminders." :
    state === "unsupported" ? "Notifications aren’t supported in this browser." :
    state === "denied" ? "Allow notifications in your device settings to enable this reminder." :
    "Saturdays at 10:00 GMT";
  return <section aria-label="Reminders" style={{ display:"grid", gap:8 }}>
    <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", flexWrap:"wrap", gap:12, minHeight:48 }}>
      <div style={{ display:"grid", gap:4 }}>
        <span style={{ fontSize:15, color:"var(--text)" }}>Balance check reminder</span>
        <span style={{ fontSize:13, color:"var(--text2)" }}>{detail}</span>
      </div>
      {(state === "off" || state === "on") && <Button variant="quiet" size="compact" loading={working}
        loadingLabel="Saving" aria-label={state === "on" ? "Turn off balance check reminder" : "Enable balance check reminder"}
        onClick={change}>{state === "on" ? "Turn off" : "Enable"}</Button>}
    </div>
    {notice && <div role="status" style={{ fontSize:13, color:"var(--text2)" }}>{notice}</div>}
  </section>;
}
