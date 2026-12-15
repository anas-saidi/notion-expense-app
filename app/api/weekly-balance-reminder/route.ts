import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { endpointId, parseSubscription, pushEndpoint, reminderConfig, reminderPool } from "@/lib/weekly-balance-reminder";

export const dynamic = "force-dynamic";
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const identity = (req: NextRequest) => verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
export async function GET(req: NextRequest) {
  const config = reminderConfig();
  if (!config) return reply({ available: false });
  if (!(await identity(req))?.notionUserId) return reply({ error: "Sign in to manage reminders." }, 401);
  return reply({ available: true, publicKey: config.publicKey });
}
export async function POST(req: NextRequest) {
  const session = await identity(req);
  if (!session?.notionUserId) return reply({ error: "Sign in to manage reminders." }, 401);
  if (req.headers.get("origin") !== req.nextUrl.origin || !req.headers.get("content-type")?.startsWith("application/json")) {
    return reply({ error: "Invalid reminder request." }, 403);
  }
  const config = reminderConfig();
  if (!config) return reply({ error: "Reminders aren’t available yet." }, 503);
  try {
    const raw = await req.text();
    if (raw.length > 4096) return reply({ error: "Invalid device details." }, 400);
    let body;
    try { body = JSON.parse(raw); } catch { return reply({ error: "Invalid device details." }, 400); }
    if (!body || !["check","enable","disable"].includes(body.action)) return reply({ error: "Invalid reminder request." }, 400);
    const endpoint = pushEndpoint(body.subscription?.endpoint);
    if (!endpoint) return reply({ error: "This device can’t receive the reminder." }, 400);
    const id = endpointId(endpoint), owner = session.notionUserId;
    const pool = reminderPool(config.databaseUrl);
    if (body.action === "check") {
      const result = await pool.query("SELECT 1 FROM finance_balance_reminder_devices WHERE id=$1 AND owner_id=$2", [id, owner]);
      return reply({ enabled: result.rowCount === 1 });
    }
    if (body.action === "disable") {
      await pool.query("DELETE FROM finance_balance_reminder_devices WHERE id=$1 AND owner_id=$2", [id, owner]);
      return reply({ enabled: false });
    }
    const subscription = parseSubscription(body.subscription);
    if (!subscription) return reply({ error: "This device can’t receive the reminder." }, 400);
    const result = await pool.query(
      `INSERT INTO finance_balance_reminder_devices (id,owner_id,subscription)
       VALUES ($1,$2,$3::jsonb)
       ON CONFLICT (id) DO UPDATE SET owner_id=excluded.owner_id, subscription=excluded.subscription
       WHERE finance_balance_reminder_devices.owner_id=excluded.owner_id OR
             finance_balance_reminder_devices.subscription=excluded.subscription`,
      [id, owner, JSON.stringify(subscription)]
    );
    // The same browser subscription may be explicitly re-enabled after switching
    // accounts; only proof of possession of both browser keys can transfer it.
    if (result.rowCount !== 1) return reply({ error: "Turn off the reminder on this device before trying again." }, 409);
    return reply({ enabled: true });
  } catch { return reply({ error: "Couldn’t save this device’s reminder. Try again." }, 503); }
}
