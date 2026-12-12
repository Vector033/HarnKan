import { adminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const ts = new Date().toISOString();
  try {
    const { data, error } = await adminClient().rpc("health_check").abortSignal(AbortSignal.timeout(5000));
    const ok = !error && Boolean((data as { ok?: boolean } | null)?.ok);
    if (!ok) {
      return Response.json({ ok: false, db: "degraded", ts }, { status: 503, headers: { "cache-control": "no-store" } });
    }
    return Response.json(
      { ok: true, db: "up", ts },
      { status: 200, headers: { "cache-control": "public, s-maxage=60, stale-while-revalidate=300" } },
    );
  } catch {
    return Response.json({ ok: false, db: "degraded", ts }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
