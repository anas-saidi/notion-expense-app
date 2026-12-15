import { NextRequest, NextResponse } from "next/server";
import webPush from "web-push";
import { requireBearerToken } from "@/lib/shortcut-auth";
import { parseSubscription, reminderConfig, reminderPayload, reminderPool, saturdaySlot } from "@/lib/weekly-balance-reminder";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(req: NextRequest) {
  const auth = requireBearerToken(req, "CRON_SECRET", "Balance reminder");
  if (!auth.ok) return auth.response;
  const slot = saturdaySlot(), config = reminderConfig();
  if (!config || !slot) return NextResponse.json({ sent: 0, skipped: true });
  try {
    const pool = reminderPool(config.databaseUrl);
    // Atomically claim every opted-in device once per Saturday. Do not retry an
    // uncertain push outcome; a missed reminder is preferable to duplicates.
    const result = await pool.query(
      `UPDATE finance_balance_reminder_devices SET claimed_week=$1
        WHERE claimed_week IS NULL OR claimed_week < $1 RETURNING id, subscription`, [slot]);
    let sent = 0, failed = 0;
    for (let i=0; i<result.rows.length; i+=8) {
      await Promise.all(result.rows.slice(i,i+8).map(async row => {
        try {
          const subscription = parseSubscription(row.subscription);
          if (!subscription) { failed++; return; }
          await webPush.sendNotification(subscription, reminderPayload, {
            TTL: 3600, timeout: 4000, urgency: "normal", topic: "weekly-balance-check",
            vapidDetails: { subject: config.subject, publicKey: config.publicKey, privateKey: config.privateKey }
          });
          sent++;
        } catch (error) {
          failed++;
          const status = (error as {statusCode?:number}).statusCode;
          if (status === 404 || status === 410) {
            try { await pool.query("DELETE FROM finance_balance_reminder_devices WHERE id=$1 AND subscription=$2::jsonb AND claimed_week=$3", [row.id, JSON.stringify(row.subscription), slot]); } catch { /* Leave no endpoint in logs. */ }
          }
        }
      }));
    }
    return NextResponse.json({ sent, failed });
  } catch { return NextResponse.json({ error: "Balance reminder delivery unavailable." }, { status: 503 }); }
}
