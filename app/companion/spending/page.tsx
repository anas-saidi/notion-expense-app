import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { SESSION_COOKIE, isAllowedNotionIdentity, verifySessionToken } from "@/lib/auth";
import { companionConfig } from "@/lib/pwa-companion/config";
import { loadWeeklySpending } from "@/lib/pwa-companion/finance";
import { Money } from "@/app/components/Money";
import "../companion.css";

export const dynamic = "force-dynamic";

export default async function WeeklySpending() {
  const config = companionConfig();
  const user = await verifySessionToken(cookies().get(SESSION_COOKIE)?.value);
  if (!config || !user || !isAllowedNotionIdentity({ email: user.email, id: user.notionUserId })) notFound();
  const data = await loadWeeklySpending(config.origin).catch(() => null);

  return <main className="companion-page">
    <a href="/" className="companion-back">Back to Home</a>
    <h1>Spent this week</h1>
    {data ? <>
      <p>Couple · Monday–Sunday</p>
      <p><strong><Money value={data.breakdown.total} currency /></strong></p>
      {data.breakdown.spending.length ? <ul className="companion-breakdown">
        {data.breakdown.spending.map(row => <li key={row.id}>
          <span>{row.name}</span><Money value={row.net} currency />
        </li>)}
      </ul> : <p>No spending this week.</p>}
    </> : <p role="alert">Spending is unavailable. Reload to try again.</p>}
  </main>;
}
