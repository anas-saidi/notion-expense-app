import { NextRequest } from "next/server";
import { requireBearerToken } from "@/lib/shortcut-auth";
import { billToday } from "@/lib/bills";
import { readBills } from "@/lib/notion-bills";
import { companionConfig } from "@/lib/pwa-companion/config";
import { billReminders } from "@/lib/pwa-companion/reminders";
import { parsePushSubscription, reply, sendBillPush } from "@/lib/pwa-companion/server";
import { companionStore } from "@/lib/pwa-companion/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const auth = requireBearerToken(request, "CRON_SECRET", "Bill reminders");
  if (!auth.ok) return auth.response;
  const config = companionConfig();
  const notionToken = process.env.NOTION_TOKEN;
  if (!config || !notionToken) return reply({ enabled: false });
  try {
    const store = companionStore(config.household);
    await store.cleanup();
    if (!config.push) return reply({ enabled: false });
    const devices = await store.devices();
    if (!devices.length) return reply({ sent: 0 });
    // Read the authoritative schedule and linked payments immediately before dispatch.
    const bills = await readBills(notionToken);
    const reminders = billReminders(bills, billToday());
    let sent = 0, failed = 0;
    for (const device of devices) {
      const subscription = parsePushSubscription(device.subscription);
      if (!subscription) continue;
      for (const reminder of reminders) {
        if (!(await store.claim(device.endpoint_hash, device.user_id, reminder.occurrence, reminder.kind))) continue;
        try {
          await sendBillPush(subscription, config.push, reminder.title);
          sent++;
        } catch (error) {
          const status = (error as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) {
            await store.removeDevice(device.endpoint_hash, device.user_id);
            break;
          }
          failed++;
        }
      }
    }
    return reply({ sent, failed }, failed ? 502 : 200);
  } catch {
    return reply({ error: "Bill reminders unavailable." }, 503);
  }
}
