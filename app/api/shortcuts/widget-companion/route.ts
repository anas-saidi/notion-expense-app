import { companionConfig } from "@/lib/pwa-companion/config";
import { companionStore, isLinkId, isSecret } from "@/lib/pwa-companion/store";
import { loadWeeklySpending } from "@/lib/pwa-companion/finance";
import { readObject, reply } from "@/lib/pwa-companion/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const config = companionConfig();
  if (!config) return reply({ error: "Unavailable." }, 404);
  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : null;
  if (!isSecret(token)) return reply({ error: "Connect the widget in Finance." }, 401);
  try {
    if (!(await companionStore(config.household).widgetOwner(token))) {
      return reply({ error: "Connect the widget in Finance." }, 401);
    }
    const { widget } = await loadWeeklySpending(config.origin);
    return reply(widget);
  } catch {
    return reply({ error: "Spending unavailable. Refresh to try again." }, 503);
  }
}

export async function POST(request: Request) {
  const config = companionConfig();
  if (!config) return reply({ error: "Unavailable." }, 404);
  const data = await readObject(request);
  if (!isLinkId(data?.id) || !isSecret(data.proof)) return reply({ error: "Invalid connection." }, 400);
  try {
    const store = companionStore(config.household);
    if (data.action === "bind") {
      const proof = await store.bind(data.id, data.proof);
      return proof ? reply({ proof }) : reply({ error: "Connection expired. Start again in Finance." }, 409);
    }
    if (data.action === "redeem") {
      const token = await store.redeem(data.id, data.proof);
      return token ? reply({ token }) : reply({ error: "Approve the connection in Finance or start again." }, 409);
    }
    return reply({ error: "Invalid request." }, 400);
  } catch {
    return reply({ error: "Widget connection unavailable. Try again." }, 503);
  }
}
