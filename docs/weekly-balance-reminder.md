# Weekly balance check reminder

Settings → Balance check reminder → Enable. Permission is requested only on tap.
On iPhone, add the PWA to the Home Screen and launch it there first. The setting is per browser installation. Saturday at 10:00 GMT means during the 10:00–10:59 scheduler window. Delivery is best-effort and has a one-hour TTL. A tap opens Accounts; no bank values appear in the notification.

## Release checklist

1. The canonical Finance Vercel production build verifies the schema and applies the dedicated Supabase migration once if needed. The build fails safely if the database or permissions cannot be verified. This does not alter the ledger or mirror.
2. Reuse the existing Finance Web Push VAPID pair and cron bearer secret. The existing bill reminder and balance reminder share the browser subscription but keep separate delivery preferences. Never rotate the shared pair for this feature.
3. On a physical iPhone with the intended Home Screen origin, verify opt-in, lock-screen delivery with the app closed, routing into Accounts and opt-out. Use a separate opted-in test device. No all-device manual test endpoint is provided.
4. If disabled operationally, remove the weekly reminder endpoint and cron in a rollback; keep the shared VAPID configuration intact so bill reminders continue. The backend intentionally does not retry an uncertain send in the same weekly slot.

This does not move money, change transactions, mark accounts checked, or change existing TickTick or native app reminders.
