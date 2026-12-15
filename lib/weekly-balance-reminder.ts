import { createHash } from "node:crypto";
import { Pool } from "pg";
import { databaseConnectionOptions } from "./database-tls";

export const reminderPayload = "weekly-balance-check";
type Subscription = { endpoint: string; keys: { auth: string; p256dh: string } };
const permittedHosts = /^(?:web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com)$/i;

export function pushEndpoint(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048 || /\s/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && permittedHosts.test(url.hostname) && !url.port &&
      !url.username && !url.password && !url.hash && url.pathname.length > 1 ? url.href : null;
  } catch { return null; }
}
function keyBytes(value: unknown, length: number) {
  return typeof value === "string" && /^[\w-]+$/.test(value) &&
    Buffer.from(value, "base64url").byteLength === length;
}
export function parseSubscription(input: { endpoint?: unknown; keys?: { auth?: unknown; p256dh?: unknown } } | null): Subscription | null {
  const endpoint = pushEndpoint(input?.endpoint);
  const auth = input?.keys?.auth, p256dh = input?.keys?.p256dh;
  if (!endpoint || !keyBytes(auth, 16) || !keyBytes(p256dh, 65) ||
      Buffer.from(p256dh as string, "base64url")[0] !== 4) return null;
  return { endpoint, keys: { auth: auth as string, p256dh: p256dh as string } };
}
// Fixed GMT and a bounded window: handles Vercel's within-the-hour scheduling
// without sending delayed or manually-triggered reminders on the wrong day.
export function saturdaySlot(now = new Date()): string | null {
  return now.getUTCDay() === 6 && now.getUTCHours() === 10 ? now.toISOString().slice(0, 10) : null;
}
export function reminderConfig() {
  if (process.env.VERCEL_ENV === "production" &&
      process.env.APP_URL?.replace(/\/$/, "") !== "https://notion-expense-app-nine.vercel.app") return null;
  const { FINANCE_VAPID_PUBLIC: publicKey, FINANCE_VAPID_PRIVATE: privateKey, FINANCE_VAPID_SUBJECT: subject, DATABASE_URL: databaseUrl } = process.env;
  if (!keyBytes(publicKey,65) || !keyBytes(privateKey,32) || !subject?.startsWith("mailto:") || !databaseUrl) return null;
  return { publicKey: publicKey!, privateKey: privateKey!, subject, databaseUrl };
}
export const endpointId = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex");

const globals = globalThis as typeof globalThis & { financeWeeklyPushPool?: Pool };
export function reminderPool(databaseUrl: string) {
  if (!globals.financeWeeklyPushPool) {
    const pool = new Pool({ ...databaseConnectionOptions(databaseUrl), max: 2, idleTimeoutMillis: 15000, connectionTimeoutMillis: 5000, statement_timeout: 8000 });
    pool.on("error", () => console.error("Balance reminder connection failed"));
    globals.financeWeeklyPushPool = pool;
  }
  return globals.financeWeeklyPushPool;
}
