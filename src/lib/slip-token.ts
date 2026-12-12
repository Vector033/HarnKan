import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { SlipSummary } from "@/lib/trip/types";

/**
 * A short-lived, server-signed receipt of what the slip route read. The
 * browser can hand it back to record the payment ("the data is right"), but
 * cannot change a field or invent one: the signature covers all of it.
 * `jti` binds each claim to a single idempotent payment primary key.
 */
export interface SlipClaim {
  jti: string;
  userId: string;
  tripId: string;
  from: string;
  to: string;
  amount: number;
  slip: SlipSummary;
  exp: number;
}

const TTL_MS = 15 * 60_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function key() {
  const secret = process.env.SLIP_CLAIM_SECRET || process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SLIP_CLAIM_SECRET or SUPABASE_SECRET_KEY is not set");
  return createHmac("sha256", secret).update("harnkan:slip-claim:v1").digest();
}

export function signSlipClaim(claim: Omit<SlipClaim, "exp" | "jti">): string {
  const payload: SlipClaim = { ...claim, jti: randomUUID(), exp: Date.now() + TTL_MS };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const mac = createHmac("sha256", key()).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export function verifySlipClaim(token: string): SlipClaim | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, mac] = parts;
  if (!body || !mac) return null;
  const expected = createHmac("sha256", key()).update(body).digest();
  const given = Buffer.from(mac, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const claim = JSON.parse(Buffer.from(body, "base64url").toString()) as Partial<SlipClaim>;
    if (
      typeof claim.jti !== "string" ||
      !UUID_RE.test(claim.jti) ||
      typeof claim.userId !== "string" ||
      typeof claim.tripId !== "string" ||
      typeof claim.exp !== "number"
    ) {
      return null;
    }
    return claim.exp > Date.now() ? (claim as SlipClaim) : null;
  } catch {
    return null;
  }
}
