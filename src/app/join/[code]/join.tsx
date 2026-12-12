"use client";

import { Clock, Lock, Ticket, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { InkBandWatermark, MemberTile, memberTint } from "@/components/ui";
import { ensureUser, supabase } from "@/lib/supabase/client";

interface Preview {
  trip_id: string;
  name: string;
  locked: boolean;
  already_member: boolean;
  pending_member: string | null;
  members: { id: string; nickname: string; claimed: boolean }[];
}

const PENDING_POLL_MS = 5000;
const MAX_CHIPS = 8;

export function Join() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const [preview, setPreview] = useState<Preview | null | "missing" | "offline">(null);
  const [nickname, setNickname] = useState("");
  const [claim, setClaim] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const user = await ensureUser();
    if (!user) return setPreview("offline");
    const { data, error } = await supabase().rpc("trip_preview", { p_code: code });
    if (error) return setPreview(error.code ? "missing" : "offline");
    if (!data) return setPreview("missing");
    const p = data as unknown as Preview;
    if (p.already_member) return router.replace(`/t/${p.trip_id}`);
    setPreview(p);
    const { data: profile } = await supabase().from("profiles").select("nickname").maybeSingle();
    if (profile?.nickname) setNickname((n) => n || profile.nickname!);
  }, [code, router]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  // While a claim waits for the owner, check back until it is approved or turned down.
  const waiting = typeof preview === "object" && preview?.pending_member;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => void load(), PENDING_POLL_MS);
    return () => clearInterval(t);
  }, [waiting, load]);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error } = await supabase().rpc("join_trip", {
      p_code: code,
      ...(claim ? { p_member_id: claim } : { p_nickname: nickname }),
    });
    setBusy(false);
    if (error) {
      setError(
        /nickname_taken/.test(error.message)
          ? "มีเพื่อนในทริปใช้ชื่อเล่นนี้แล้ว ถ้าชื่อนั้นคือคุณ ลองกดเลือกชื่อด้านบน หรือเติมตัวอักษรต่อท้ายสักนิดครับ"
          : /already_claimed/.test(error.message)
            ? "ชื่อนี้มีเพื่อนกดเลือกไปแล้วครับ ลองพิมพ์ชื่อใหม่ดูนะ"
            : /trip_locked/.test(error.message)
              ? "ทริปนี้ปิดรับสมาชิกใหม่แล้ว ลองทักเจ้าของทริปให้เปิดรับเพิ่มครับ"
              : /trip_full/.test(error.message)
                ? "ทริปนี้มีสมาชิกครบ 50 คนแล้ว"
                : "เข้าทริปไม่สำเร็จ ลองกดใหม่อีกครั้งครับ",
      );
      return;
    }
    const r = data as { trip_id: string; status: string };
    if (r.status === "pending") return void load();
    router.replace(`/t/${r.trip_id}`);
  }

  if (preview === null) return <Shell>กำลังเปิดคำเชิญ…</Shell>;
  if (preview === "missing")
    return (
      <Shell action={{ href: "/", label: "กลับหน้าแรก" }}>
        ไม่พบทริปนี้ครับ ลิงก์อาจพิมพ์ผิด ถูกแบน หรือเจ้าของทริปเปลี่ยนลิงก์ใหม่แล้ว
      </Shell>
    );
  if (preview === "offline") return <Shell>ต้องเชื่อมต่ออินเทอร์เน็ตก่อนเปิดลิงก์เชิญครั้งแรกครับ</Shell>;

  const tint = (id: string) => memberTint(preview.members, id);
  const unclaimed = preview.members.filter((m) => !m.claimed);
  const pendingName = preview.members.find((m) => m.id === preview.pending_member)?.nickname;
  const claimedName = preview.members.find((m) => m.id === claim)?.nickname;

  return (
    <div className="mx-auto min-h-dvh max-w-lg lg:grid lg:max-w-none lg:grid-cols-2">
      <header className="ink-band rounded-b-[28px] bg-ink px-5 pb-7 pt-[max(2.5rem,env(safe-area-inset-top))] text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:items-end lg:justify-center lg:rounded-none lg:px-16 lg:py-16">
        <InkBandWatermark variant="panel" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: "radial-gradient(ellipse 85% 60% at 50% 42%, rgb(20 48 43 / 0.7) 0%, transparent 100%)",
          }}
        />
        <div className="relative z-10 lg:w-full lg:max-w-md">
          <p className="inline-flex items-center gap-1.5 rounded-md border border-t1/25 bg-white/[0.08] px-2.5 py-1 text-meta font-semibold text-t1">
            <Ticket className="size-4" strokeWidth={1.75} aria-hidden />
            ชวนเข้าทริป · หารกัน
          </p>
          <h1 className={`mt-3 text-balance break-words font-bold ${[...preview.name].length > 24 ? "text-title" : "text-display"}`}>{preview.name}</h1>
          <p className="mt-2 text-body text-on-ink-muted">เข้ามาช่วยกันจดรายจ่ายและดูสรุปยอดโอนได้ทันที ไม่ต้องสมัครสมาชิก</p>
          {!preview.locked && preview.members.length > 0 && (
            <div className="mt-5">
              <p className="text-meta text-on-ink-muted">อยู่ในทริปแล้ว {preview.members.length} คน</p>
              <ul className="mt-2 flex flex-wrap gap-2" aria-label="สมาชิกในทริป">
                {preview.members.slice(0, MAX_CHIPS).map((m) => (
                  <li key={m.id} className="flex min-w-0 items-center gap-1.5 rounded-lg bg-white/10 py-1 pl-1 pr-2.5 text-meta">
                    <MemberTile name={m.nickname} tint={tint(m.id)} size={24} />
                    <span className="min-w-0 break-words">{m.nickname}</span>
                  </li>
                ))}
                {preview.members.length > MAX_CHIPS && (
                  <li className="flex items-center px-1 text-meta text-on-ink-muted">และอีก {preview.members.length - MAX_CHIPS} คน</li>
                )}
              </ul>
            </div>
          )}
        </div>
      </header>

      <main className="px-4 pt-5 lg:w-full lg:max-w-xl lg:self-center lg:px-12 lg:py-16">
        {preview.pending_member ? (
          <div className="coupon flex gap-3 p-4" role="status">
            <Clock className="mt-0.5 size-5 shrink-0 text-wait" strokeWidth={1.75} aria-hidden />
            <div>
              <p className="font-bold">ส่งคำขอเป็น “{pendingName}” แล้ว</p>
              <p className="mt-1 text-body text-muted">
                เพื่อความปลอดภัย เจ้าของทริปต้องกดยืนยันก่อนว่าคุณคือ {pendingName} หน้านี้จะพาเข้าทริปให้เองทันทีที่ยืนยันครับ
              </p>
            </div>
          </div>
        ) : preview.locked ? (
          <div className="coupon flex gap-3 p-4">
            <Lock className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} aria-hidden />
            <div>
              <p className="font-bold">ลิงก์นี้ปิดรับสมาชิกใหม่แล้ว</p>
              <p className="mt-1 text-body text-muted">
                ลิงก์อาจหมดอายุ (ใช้ได้ 7{"\u00A0"}วัน) หรือเจ้าของทริปล็อกกลุ่มไว้แล้ว ลองทักเจ้าของทริปเพื่อขอลิงก์ใหม่ครับ
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={join} className="coupon space-y-5 p-4">
            {unclaimed.length > 0 && (
              <fieldset>
                <legend className="label">เพื่อนใส่ชื่อคุณรอไว้แล้วหรือยัง?</legend>
                <p className="mb-2.5 text-meta text-muted">
                  ถ้ามีชื่อตัวเองอยู่ด้านล่าง กดเลือกได้เลยครับ เพื่อนจะได้ไม่นับยอดซ้ำกับชื่อใหม่
                </p>
                <div className="flex flex-wrap gap-2">
                  {unclaimed.map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => setClaim(claim === m.id ? null : m.id)}
                      className={`btn pl-2 ${claim === m.id ? "border-ink ring-2 ring-ink" : ""}`}
                      aria-pressed={claim === m.id}
                    >
                      <MemberTile name={m.nickname} tint={tint(m.id)} size={28} />
                      <span className="min-w-0 break-words">ฉันคือ {m.nickname}</span>
                    </button>
                  ))}
                </div>
                {claim && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-ground px-3 py-2 text-meta text-muted">
                    <span>เลือก “{claimedName}” แล้ว · เจ้าของทริปจะกดยืนยันให้อีกที</span>
                    <button type="button" className="font-semibold text-ink underline" onClick={() => setClaim(null)}>
                      พิมพ์ชื่อใหม่แทน
                    </button>
                  </div>
                )}
              </fieldset>
            )}
            {!claim && (
              <div>
                {unclaimed.length > 0 && (
                  <p className="mb-3 flex items-center gap-3 text-meta text-muted">
                    <span className="h-px flex-1 border-b border-dashed border-perf" aria-hidden />
                    <span>หรือยังไม่มีชื่อคุณ</span>
                    <span className="h-px flex-1 border-b border-dashed border-perf" aria-hidden />
                  </p>
                )}
                <label className="label" htmlFor="nickname">
                  ชื่อเล่นของคุณ
                </label>
                <input
                  id="nickname"
                  className="input"
                  required
                  maxLength={30}
                  autoComplete="nickname"
                  enterKeyHint="done"
                  placeholder="ชื่อที่เพื่อนเรียกในทริป"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                />
              </div>
            )}
            {error && (
              <p className="flex items-start gap-2 rounded-lg bg-owe-soft px-3.5 py-2.5 text-body text-owe" role="alert">
                <TriangleAlert className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} aria-hidden />
                <span>{error}</span>
              </p>
            )}
            <button className="btn-primary w-full" disabled={busy || (!claim && !nickname.trim())}>
              {busy ? "กำลังพาเข้าทริป…" : claim ? `ขอเข้าทริปในชื่อ ${claimedName}` : "เข้าทริป"}
            </button>
          </form>
        )}
        <p className="mt-4 text-center text-meta text-muted">
          <Link href="/privacy" className="inline-flex min-h-12 items-center whitespace-nowrap px-2 underline">
            ข้อมูลที่เราเก็บ
          </Link>
        </p>
      </main>
    </div>
  );
}

function Shell({ children, action }: { children: React.ReactNode; action?: { href: string; label: string } }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-4 px-6 text-center text-body text-muted">
      <p className="max-w-[34ch]">{children}</p>
      {action && (
        <Link href={action.href} className="btn">
          {action.label}
        </Link>
      )}
    </main>
  );
}
