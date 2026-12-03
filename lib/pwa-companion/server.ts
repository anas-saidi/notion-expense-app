import { ECDH } from "node:crypto";

export type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };
export type Keys = { subject: string; publicKey: string; privateKey: string };
const webPush: { sendNotification: (subscription: Subscription, payload: string,
  options: { TTL: number; timeout: number; vapidDetails: Keys }) => Promise<unknown> } = require("web-push");

function decodeKey(value: unknown, bytes: number) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const decoded = Buffer.from(value, "base64url");
  return decoded.length === bytes && decoded.toString("base64url") === value ? decoded : null;
}

export function parsePushSubscription(value: unknown): Subscription | null {
  if (!value || typeof value !== "object") return null;
  const { endpoint, keys } = value as Partial<Subscription>;
  if (typeof endpoint !== "string" || endpoint.length > 2048 || !keys) return null;
  try {
    const url = new URL(endpoint);
    const apple = /^(?:[a-z0-9-]+\.)*push\.apple\.com$/.test(url.hostname);
    const fcm = url.hostname === "fcm.googleapis.com" && url.pathname.startsWith("/fcm/send/");
    const mozilla = url.hostname === "updates.push.services.mozilla.com" && url.pathname.startsWith("/wpush/");
    if (url.protocol !== "https:" || url.port || url.username || url.password || url.hash ||
        url.search || url.pathname === "/" || !(apple || fcm || mozilla)) return null;
    const publicKey = decodeKey(keys.p256dh, 65);
    if (!publicKey || publicKey[0] !== 4 || !decodeKey(keys.auth, 16)) return null;
    ECDH.convertKey(publicKey, "prime256v1");
    return { endpoint: url.href, keys: { p256dh: keys.p256dh, auth: keys.auth } };
  } catch {
    return null;
  }
}

export function sendBillPush(subscription: Subscription, keys: Keys, title: string) {
  return webPush.sendNotification(subscription, JSON.stringify({ title, body: "", path: "/?view=bills" }),
    { TTL: 6 * 3600, timeout: 8000, vapidDetails: keys });
}

export function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function readObject(request: Request): Promise<Record<string, unknown> | null> {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let raw = "";
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 4096) {
        await reader.cancel();
        return null;
      }
      raw += decoder.decode(value, { stream: true });
    }
    const data = JSON.parse(raw + decoder.decode());
    return data && typeof data === "object" && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}
