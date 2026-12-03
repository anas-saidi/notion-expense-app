import { NextRequest } from "next/server";
import { SESSION_COOKIE, isAllowedNotionIdentity, verifySessionToken } from "@/lib/auth";
import { mirrorScope } from "@/lib/mirror/store";

export function companionConfig() {
  const { FINANCE_COMPANION_ENABLED, DATABASE_URL, APP_URL, NOTION_TOKEN, FINANCE_VAPID_PUBLIC, FINANCE_VAPID_PRIVATE, FINANCE_VAPID_SUBJECT } = process.env;
  if (FINANCE_COMPANION_ENABLED !== "1" || !DATABASE_URL || !APP_URL || !NOTION_TOKEN) return null;
  try {
    const url = new URL(APP_URL);
    if (url.protocol !== "https:" || url.href !== url.origin + "/") return null;
    return {
      origin: url.origin, household: mirrorScope(NOTION_TOKEN),
      push: FINANCE_VAPID_PUBLIC && FINANCE_VAPID_PRIVATE && FINANCE_VAPID_SUBJECT
        ? { publicKey: FINANCE_VAPID_PUBLIC, privateKey: FINANCE_VAPID_PRIVATE, subject: FINANCE_VAPID_SUBJECT } : null,
    };
  } catch { return null; }
}

export async function companionOwner(request: NextRequest) {
  const session = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session?.notionUserId || !isAllowedNotionIdentity({ email: session.email, id: session.notionUserId })) return null;
  return { id: session.notionUserId, email: session.email };
}
