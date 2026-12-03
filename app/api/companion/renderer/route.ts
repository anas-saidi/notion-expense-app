import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { companionConfig, companionOwner } from "@/lib/pwa-companion/config";
import { reply } from "@/lib/pwa-companion/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!companionConfig() || !(await companionOwner(request))) return reply({ error: "Unavailable." }, 404);
  const script = await readFile(join(process.cwd(), "public", "PWA Widget.js"), "utf8");
  return Response.json({
    name: "PWA Widget", script, icon: { color: "blue", glyph: "chart-bar" },
    always_run_in_app: true, share_sheet_inputs: [],
  }, { headers: {
    "Content-Disposition": 'attachment; filename="PWA Widget.scriptable"',
    "Cache-Control": "private, no-store",
  } });
}
