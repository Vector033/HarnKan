import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpcMock = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({
  adminClient: () => ({ rpc: rpcMock }),
}));

import { GET } from "./route";

describe("GET /api/cron/keepalive", () => {
  const prevSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    rpcMock.mockReset();
    process.env.CRON_SECRET = "super-secret-cron";
  });

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prevSecret;
  });

  it("returns 503 when CRON_SECRET is unset", async () => {
    delete process.env.CRON_SECRET;
    const res = await GET(new Request("https://harnkan-ten.vercel.app/api/cron/keepalive"));
    expect(res.status).toBe(503);
  });

  it("returns 401 when bearer header is missing or wrong", async () => {
    const r1 = await GET(new Request("https://harnkan-ten.vercel.app/api/cron/keepalive"));
    const r2 = await GET(
      new Request("https://harnkan-ten.vercel.app/api/cron/keepalive", {
        headers: { authorization: "Bearer wrong-secret" },
      }),
    );
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("pings keepalive_ping when authorized", async () => {
    rpcMock.mockResolvedValue({ data: { ok: true, last_ping: "2026-12-12T00:00:00Z", hits: 4 }, error: null });
    const res = await GET(
      new Request("https://harnkan-ten.vercel.app/api/cron/keepalive", {
        headers: { authorization: "Bearer super-secret-cron" },
      }),
    );
    expect(res.status).toBe(200);
    expect(rpcMock).toHaveBeenCalledWith("keepalive_ping");
    expect(await res.json()).toEqual({ ok: true, last_ping: "2026-12-12T00:00:00Z", hits: 4 });
  });
});
