"use client";

import { useEffect, useState } from "react";
import { Button } from "../components/ui/Button";
import { companionAction, enablePush, disablePush } from "@/lib/pwa-companion/client";
import "./companion.css";

type DeviceLink = { id: string; origin: string; invitation?: string; approved?: boolean };
const linkKey = "finance-widget-link";

function openScript(link: DeviceLink, mode: "connect" | "finish") {
  const query = new URLSearchParams({ origin: link.origin, id: link.id, mode, label: "Couple Finance" });
  if (mode === "connect" && link.invitation) query.set("invitation", link.invitation);
  return "scriptable:///run/PWA%20Widget?" + query;
}

export default function CompanionPage() {
  const [ready, setReady] = useState(false);
  const [push, setPush] = useState(false);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState(false);
  const [link, setLink] = useState<DeviceLink | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark" || saved === "system") document.documentElement.dataset.theme = saved;
    const stored = sessionStorage.getItem(linkKey);
    if (stored) {
      try { setLink(JSON.parse(stored)); } catch { sessionStorage.removeItem(linkKey); }
    }
    fetch("/api/companion", { cache: "no-store" }).then(async response => {
      if (!response.ok) throw new Error("iPhone setup is unavailable.");
      const data = await response.json();
      setPush(Boolean(data.publicKey));
      setReady(true);
    }).catch(() => {
      setError(true);
      setStatus("iPhone setup is unavailable.");
    });
  }, []);

  async function run(operation: () => Promise<void>, success: string) {
    setPending(true);
    setStatus("");
    setError(false);
    try {
      await operation();
      setStatus(success);
    } catch (failure) {
      setStatus(failure instanceof Error ? failure.message : "Could not finish. Try again.");
      setError(true);
    } finally {
      setPending(false);
    }
  }

  function remember(next: DeviceLink) {
    // Keep the one-use invitation in memory only.
    sessionStorage.setItem(linkKey, JSON.stringify({ id: next.id, origin: next.origin, approved: next.approved }));
    setLink(next);
  }

  return <main className="companion-page">
    <a href="/" className="companion-back">Back to Home</a>
    <h1>iPhone setup</h1>
    {ready && <>
      {push && <section aria-labelledby="push-title">
        <h2 id="push-title">Bill reminders</h2>
        <p>Open Finance from your Home Screen to get an alert on the due date and once the next day if the bill is still unpaid.</p>
        <div className="companion-actions">
          <Button disabled={pending} onClick={() => void run(enablePush, "Bill reminders enabled on this device.")}>Enable reminders</Button>
          <Button variant="quiet" disabled={pending} onClick={() => void run(disablePush, "Bill reminders turned off on this device.")}>Turn off reminders</Button>
        </div>
      </section>}
      <section aria-labelledby="widget-title">
        <h2 id="widget-title">Spending widget</h2>
        <ol className="companion-steps">
          <li>Install Scriptable and open the <a href="/api/companion/renderer">PWA Widget download</a> in Scriptable once.</li>
          <li>Connect, then open Scriptable. Return to this screen to approve the widget.</li>
          <li>Finish in Scriptable, then add a medium Scriptable widget to your Home Screen and select PWA Widget.</li>
        </ol>
        <div className="companion-actions">
          <Button disabled={pending} onClick={() => void run(async () => {
            remember(await companionAction<DeviceLink>("connect"));
          }, "Open Scriptable to continue.")}>Connect widget</Button>
          {link?.invitation && !link.approved && <a className="companion-back" href={openScript(link, "connect")}>Open Scriptable</a>}
          {link && !link.approved && <Button variant="quiet" disabled={pending} onClick={() => void run(async () => {
            await companionAction("approve", { id: link.id });
            remember({ id: link.id, origin: link.origin, approved: true });
          }, "Approved. Finish the connection in Scriptable.")}>Approve widget</Button>}
          {link?.approved && <a className="companion-back" href={openScript(link, "finish")}>Finish in Scriptable</a>}
          <Button variant="quiet" disabled={pending} onClick={() => void run(async () => {
            await companionAction("revoke");
            sessionStorage.removeItem(linkKey);
            setLink(null);
          }, "Widget access revoked.")}>Revoke my widgets</Button>
        </div>
      </section>
    </>}
    <p role={error ? "alert" : "status"}>{status}</p>
  </main>;
}
