import { timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return json({ error: "not_configured" }, 503);
  }

  const auth = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(auth);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return json({ error: "unauthorized" }, 401);
  }

  try {
    const { data, error } = await adminClient().rpc("keepalive_ping");
    if (error || !data) return json({ error: "db_error" }, 503);
    return json(data, 200);
  } catch {
    return json({ error: "db_error" }, 503);
  }
}

function json(body: unknown, status: number) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}
