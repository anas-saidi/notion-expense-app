import { NextRequest } from "next/server";
import { companionConfig, companionOwner } from "@/lib/pwa-companion/config";
import { companionStore, isLinkId } from "@/lib/pwa-companion/store";
import { parsePushSubscription, readObject, reply } from "@/lib/pwa-companion/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const config = companionConfig();
  if (!config || !(await companionOwner(request))) return reply({ enabled: false }, 404);
  return reply({ enabled: true, publicKey: config.push?.publicKey ?? null });
}

export async function POST(request: NextRequest) {
  const config = companionConfig();
  if (!config || request.headers.get("origin") !== config.origin) return reply({ error: "iPhone setup unavailable." }, 403);
  const owner = await companionOwner(request);
  if (!owner) return reply({ error: "Sign in to Finance again." }, 401);
  const data = await readObject(request);
  try {
    const store = companionStore(config.household);
    switch (data?.action) {
      case "connect": {
        const link = await store.createLink(owner);
        return reply({ id: link.id, invitation: link.proof, origin: config.origin });
      }
      case "approve":
        if (!isLinkId(data.id)) return reply({ error: "Connection unavailable. Start a new connection." }, 400);
        return await store.approve(data.id, owner)
          ? reply({ ok: true })
          : reply({ error: "Open Scriptable from this setup or start a new connection." }, 409);
      case "revoke":
        await store.revokeWidgets(owner);
        return reply({ ok: true });
      case "subscribe":
      case "unsubscribe": {
        const subscription = parsePushSubscription(data.subscription);
        if (!subscription) return reply({ error: "Unsupported notification subscription." }, 400);
        if (data.action === "unsubscribe") {
          await store.unsubscribe(owner, subscription.endpoint);
          return reply({ ok: true });
        }
        if (!config.push) return reply({ error: "Notifications are unavailable." }, 503);
        return await store.subscribe(owner, subscription)
          ? reply({ ok: true }) : reply({ error: "This browser is already connected to another user." }, 409);
      }
      default:
        return reply({ error: "Invalid request." }, 400);
    }
  } catch {
    return reply({ error: "iPhone setup is temporarily unavailable." }, 503);
  }
}
