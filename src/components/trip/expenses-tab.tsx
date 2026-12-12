"use client";

import { ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { formatBaht } from "@/lib/core/money";
import { shares } from "@/lib/core/split";
import type { Settlement } from "@/lib/trip/derive";
import type { Pending } from "@/lib/trip/outbox";
import type { TripController, TripState } from "@/lib/trip/store";
import type { Expense } from "@/lib/trip/types";
import { Baht, Empty, MemberTile, PendingMark, memberTint } from "../ui";
import { ExpenseSheet } from "./expense-sheet";

/** The trip's booklet number: a stable 4-digit serial printed on its coupons. */
export function tripSerial(tripId: string) {
  let h = 0;
  for (const ch of tripId) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  return `No. ${String(h % 10000).padStart(4, "0")}`;
}

/** A transfer's own coupon number: the booklet serial plus a stub number fixed by who pays whom. */
export function couponNo(tripId: string, from: string, to: string) {
  let h = 0;
  for (const ch of from + to) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `${tripSerial(tripId)}-${String((h % 99) + 1).padStart(2, "0")}`;
}

export function ExpensesTab({
  state,
  store,
  settlement,
  onOpenSettle,
}: {
  state: TripState;
  store: TripController;
  settlement: Settlement;
  onOpenSettle: () => void;
}) {
  const view = state.view!;
  const [editing, setEditing] = useState<Pending<Expense> | "new" | null>(null);
  const names = new Map(view.members.map((m) => [m.id, m.nickname]));
  const list = view.expenses.filter((e) => !e.deleted);
  const me = state.me;
  const myShare = me ? (settlement.spentBy.get(me.id) ?? 0) : 0;
  const myPayments = me ? settlement.transfers.filter((t) => t.from === me.id && t.claimedAmount < t.amount) : [];
  const myClaimed = me ? settlement.transfers.filter((t) => t.from === me.id && t.claimedAmount >= t.amount) : [];
  const allHavePromptPay = myPayments.every((t) => view.members.find((m) => m.id === t.to)?.promptpay_id);

  const byDay = new Map<string, Pending<Expense>[]>();
  for (const e of list) {
    const day = new Date(e.spent_at).toLocaleDateString("th-TH", { weekday: "short", day: "numeric", month: "short" });
    byDay.set(day, [...(byDay.get(day) ?? []), e]);
  }

  return (
    <>
      {/* One receipt, two lines: the totals read at a glance and leave room for the list. */}
      <section className="coupon divide-y divide-line" aria-label="ยอดรวม">
        <TotalRow label="ทั้งทริปจ่ายไป" satang={settlement.total} />
        <TotalRow label="ส่วนของคุณ" satang={myShare} tint={me ? memberTint(view.members, me.id) : undefined} />
      </section>

      {myPayments.length > 0 ? (
        <button
          onClick={onOpenSettle}
          className="coupon coupon-press paper-tint mt-4 flex w-full items-stretch text-left lg:hidden"
          style={{ background: memberTint(view.members, myPayments[0].to) }}
        >
          <span className="min-w-0 flex-1 px-4 py-3">
            <span className="flex items-baseline justify-between gap-2 text-meta font-medium">
              <span className="min-w-0 break-words">คุณต้องโอนให้ {myPayments.map((t) => names.get(t.to)).join(", ")}</span>
              {myPayments.length === 1 && <span className="serial">{couponNo(view.trip.id, myPayments[0].from, myPayments[0].to)}</span>}
            </span>
            <span className="mt-0.5 flex items-center gap-1 text-body font-bold">
              <span className="min-w-0">{allHavePromptPay ? <>ดู <span className="whitespace-nowrap">QR พร้อมเพย์</span>และแนบสลิป</> : "ดูยอดที่ต้องโอนและแนบสลิป"}</span>
              <ChevronRight className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
            </span>
          </span>
          <span className="perf-y perf-notch relative flex items-center border-ink/30 px-4">
            <span className="halftone-stub absolute inset-y-0 left-0 w-9" aria-hidden />
            <Baht satang={myPayments.reduce((s, t) => s + t.amount - t.claimedAmount, 0)} className="relative text-title font-semibold" />
          </span>
        </button>
      ) : me && settlement.awaitingMe.length > 0 ? (
        <button
          onClick={onOpenSettle}
          className="coupon coupon-press mt-4 flex w-full items-stretch border-wait/40 bg-wait-soft/45 text-left lg:hidden"
        >
          <span className="min-w-0 flex-1 px-4 py-3">
            <span className="block text-meta font-medium text-wait">
              เพื่อนแจ้งโอนเข้ามาแล้ว {settlement.awaitingMe.length} รายการ
            </span>
            <span className="mt-0.5 flex items-center gap-1 text-body font-bold text-ink">
              <span>เปิดหน้าสรุปยอดเพื่อกดยืนยัน</span>
              <ChevronRight className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
            </span>
          </span>
          <span className="perf-y perf-notch relative flex items-center border-wait/40 px-4">
            <span className="halftone-stub absolute inset-y-0 left-0 w-9" aria-hidden />
            <Baht satang={settlement.awaitingMe.reduce((s, p) => s + p.amount, 0)} className="relative text-title font-semibold text-wait" />
          </span>
        </button>
      ) : myClaimed.length > 0 ? (
        <button
          onClick={onOpenSettle}
          className="coupon coupon-press mt-4 flex w-full items-stretch border-wait/40 bg-paper text-left lg:hidden"
        >
          <span className="min-w-0 flex-1 px-4 py-3">
            <span className="block text-meta font-medium text-wait">
              แจ้งโอนให้ {myClaimed.map((t) => names.get(t.to)).join(", ")} แล้ว
            </span>
            <span className="mt-0.5 flex items-center gap-1 text-body font-semibold text-ink">
              <span>รอเพื่อนกดยืนยันรับเงิน</span>
              <ChevronRight className="size-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
            </span>
          </span>
          <span className="perf-y perf-notch relative flex items-center border-wait/40 px-4">
            <span className="halftone-stub absolute inset-y-0 left-0 w-9" aria-hidden />
            <Baht satang={myClaimed.reduce((s, t) => s + t.amount, 0)} className="relative text-title font-semibold text-wait" />
          </span>
        </button>
      ) : null}

      {list.length === 0 ? (
        <div className="mt-8">
          <Empty title="ยังไม่มีรายจ่าย">กดปุ่ม “เพิ่มรายจ่าย” เพื่อบันทึกรายการแรก ทุกคนในทริปจะเห็นทันที</Empty>
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          {[...byDay].map(([day, items]) => (
            <section key={day} aria-label={day}>
              {/* Guide row: stays pinned under the header while its day is in view. */}
              <h2 className="sticky top-[var(--header-h,76px)] z-10 -mx-4 flex items-center gap-3 bg-ground/95 px-4 py-2 text-meta font-semibold text-muted lg:-mx-2 lg:px-2">
                <span className="whitespace-nowrap">{day}</span>
                <span className="h-px flex-1 border-b border-dashed border-perf/70" aria-hidden />
                <span className="num font-num tabular-nums whitespace-nowrap font-medium">
                  {items.length} รายการ · {formatBaht(items.reduce((s, e) => s + e.amount, 0))} ฿
                </span>
              </h2>
              <ul className="coupon divide-y divide-line">
                {items.map((e) => (
                  <ExpenseRow key={e.id} e={e} state={state} onOpen={() => setEditing(e)} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <div className="lg:order-first lg:mb-4 lg:flex lg:items-center lg:justify-between lg:gap-3">
        <h2 className="hidden text-body font-bold lg:block">สมุดรายจ่าย</h2>
        <button
          onClick={() => setEditing("new")}
          className="btn-primary fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-[max(1rem,calc(50%-15.5rem))] z-20 h-14 rounded-[var(--radius-coupon)] px-5 shadow-[0_6px_18px_-6px_rgb(20_48_43/0.55)] lg:static lg:shadow-none"
        >
          <Plus className="size-5" strokeWidth={2.5} aria-hidden /> เพิ่มรายจ่าย
        </button>
      </div>

      {editing && (
        <ExpenseSheet
          key={editing === "new" ? "new" : editing.id}
          initial={editing === "new" ? null : editing}
          state={state}
          store={store}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function TotalRow({ label, satang, tint }: { label: string; satang: number; tint?: string }) {
  return (
    <p className={`flex items-baseline justify-between gap-3 px-4 py-3 ${tint ? "paper-tint" : ""}`} style={tint ? { background: tint } : undefined}>
      <span className="text-body font-medium">{label}</span>
      <Baht satang={satang} className="text-title font-semibold leading-tight" />
    </p>
  );
}

function ExpenseRow({ e, state, onOpen }: { e: Pending<Expense>; state: TripState; onOpen: () => void }) {
  const members = state.view!.members;
  const payer = members.find((m) => m.id === e.paid_by);
  const s = shares(e);
  const people = [...s.values()].filter((v) => v > 0).length;
  const mine = state.me ? s.get(state.me.id) : undefined;
  const editedBy =
    e.version > 1 && e.updated_by && e.updated_by !== e.created_by
      ? members.find((m) => m.user_id === e.updated_by)?.nickname
      : null;

  return (
    <li>
      <button onClick={onOpen} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-ground/60" data-testid="expense-row">
        <MemberTile name={payer?.nickname ?? "?"} tint={memberTint(members, e.paid_by)} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-semibold" title={e.title}>
            {e.title}
          </span>
          <span className="block text-meta text-muted">
            <span className="break-words">{payer?.nickname ?? "?"}</span> จ่าย · <span className="whitespace-nowrap">{splitLabel(e.split_mode, people)}</span>
            {editedBy && ` · แก้ล่าสุดโดย ${editedBy}`}
          </span>
        </span>
        <span className="text-right">
          <Baht satang={e.amount} className="block text-body font-semibold leading-tight" />
          {e.pending ? (
            <PendingMark />
          ) : (
            mine !== undefined && <span className="num font-num tabular-nums block text-meta text-muted">ส่วนคุณ {formatBaht(mine)}</span>
          )}
        </span>
      </button>
    </li>
  );
}

function splitLabel(mode: Expense["split_mode"], people: number) {
  if (mode === "equal") return `หารเท่ากัน ${people} คน`;
  if (mode === "weights") return `ตามสัดส่วน ${people} คน`;
  return `ระบุยอดเอง ${people} คน`;
}
