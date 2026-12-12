import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { signSlipClaim, verifySlipClaim } from "./slip-token";

const BASE = {
  userId: "11111111-1111-4111-8111-111111111111",
  tripId: "22222222-2222-4222-8222-222222222222",
  from: "33333333-3333-4333-8333-333333333333",
  to: "44444444-4444-4444-8444-444444444444",
  amount: 47_000,
  slip: {
    amount: 470,
    dateTime: "2026-12-10T12:00:00.000Z",
    receiverName: "แพรวา ค.",
    receiverLast4: "0003",
    bank: "KBANK",
    referenceHash: null,
    confidence: 0.95,
    reasons: [],
  },
};

describe("slip-token", () => {
  const prevSecret = process.env.SLIP_CLAIM_SECRET;
  const prevSupa = process.env.SUPABASE_SECRET_KEY;

  beforeEach(() => {
    process.env.SUPABASE_SECRET_KEY = "supa-test-secret";
    delete process.env.SLIP_CLAIM_SECRET;
  });

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.SLIP_CLAIM_SECRET;
    else process.env.SLIP_CLAIM_SECRET = prevSecret;
    if (prevSupa === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = prevSupa;
    vi.useRealTimers();
  });

  it("embeds a unique UUID jti in every claim and round-trips", () => {
    const t1 = signSlipClaim(BASE);
    const t2 = signSlipClaim(BASE);
    const c1 = verifySlipClaim(t1);
    const c2 = verifySlipClaim(t2);
    expect(c1).not.toBeNull();
    expect(c2).not.toBeNull();
    expect(c1!.jti).toMatch(/^[0-9a-f-]{36}$/i);
    expect(c1!.jti).not.toBe(c2!.jti);
    expect(c1!.amount).toBe(47_000);
  });

  it("prefers SLIP_CLAIM_SECRET over SUPABASE_SECRET_KEY when set", () => {
    process.env.SLIP_CLAIM_SECRET = "dedicated-slip-secret";
    const token = signSlipClaim(BASE);
    expect(verifySlipClaim(token)).not.toBeNull();
    process.env.SLIP_CLAIM_SECRET = "different-secret";
    expect(verifySlipClaim(token)).toBeNull();
  });

  it("rejects malformed, tampered, or expired tokens without throwing", () => {
    const token = signSlipClaim(BASE);
    const [body, mac] = token.split(".");
    expect(verifySlipClaim("not-a-token")).toBeNull();
    expect(verifySlipClaim(`${body}.badmac`)).toBeNull();
    expect(verifySlipClaim(`!!!.${mac}`)).toBeNull();
    expect(verifySlipClaim(`${body}.${mac}.extra`)).toBeNull();

    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 16 * 60_000);
    expect(verifySlipClaim(token)).toBeNull();
  });
});
