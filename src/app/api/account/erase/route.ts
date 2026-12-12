import { isSameOriginRequest } from "@/lib/api-guard";
import { adminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * PDPA self-serve erasure scoped strictly to HarnKan (`public` / `private` schemas).
 * Preserves shared `auth.users` rows so SlipJot and FactFit accounts stay intact.
 */
export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) return json({ error: "bad_origin" }, 403);

  const sb = await createClient();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return json({ error: "not_signed_in" }, 401);

  const admin = adminClient();
  const limit = await admin.rpc("note_api_action", {
    p_user: auth.user.id,
    p_action: "account_erase",
    p_limit: 5,
    p_window_secs: 3600,
  });
  if (limit.error) {
    const rateLimited = /rate_limited/.test(limit.error.message);
    return json({ error: rateLimited ? "rate_limited" : "error" }, rateLimited ? 429 : 500);
  }

  const { data, error } = await admin.rpc("erase_harnkan_user", { p_user: auth.user.id });
  if (error) return json({ error: "error" }, 500);

  await sb.auth.signOut({ scope: "global" }).catch(() => {});
  return json(data, 200);
}

function json(body: unknown, status: number) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}
