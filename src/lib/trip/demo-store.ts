"use client";

import { useMemo, useSyncExternalStore } from "react";
import { overlay } from "./outbox";
import type { TripController, TripState } from "./store";
import type { Op, Snapshot } from "./types";

const DEMO_TRIP_ID = "00000000-0000-4000-8000-00000000c001";
const DEMO_USER_MINT = "00000000-0000-4000-8000-00000000a001";
const DEMO_MEMBER_MINT = "00000000-0000-4000-8000-00000000b001";
const DEMO_MEMBER_TON = "00000000-0000-4000-8000-00000000b002";
const DEMO_MEMBER_PRAE = "00000000-0000-4000-8000-00000000b003";
const DEMO_MEMBER_JAY = "00000000-0000-4000-8000-00000000b004";

/**
 * Pure client-side demo snapshot: "ทริปเชียงใหม่ 3 วัน" with 4 members,
 * 5 mixed-split expenses (equal, weights, exact) collapsing 15 debt pairs into 3 transfers,
 * and 1 claimed slip payment waiting for มิ้นต์ to stamp "ได้รับเงินแล้ว".
 */
const DEMO_EPOCH_MS = Date.parse("2026-12-10T10:00:00.000Z");

export function createDemoSnapshot(now = new Date(DEMO_EPOCH_MS)): Snapshot {
  const iso = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * 3_600_000).toISOString();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 3_600_000).toISOString();

  return {
    trip: {
      id: DEMO_TRIP_ID,
      name: "ทริปเชียงใหม่ 3 วัน",
      invite_code: "chiangmai",
      created_by: DEMO_USER_MINT,
      created_at: iso(72),
      locked: false,
      invite_expires_at: expiresAt,
    },
    members: [
      {
        id: DEMO_MEMBER_MINT,
        trip_id: DEMO_TRIP_ID,
        user_id: DEMO_USER_MINT,
        pending_user_id: null,
        nickname: "มิ้นต์",
        promptpay_id: "0810000001",
        payee_name: "มินตรา ส.",
        created_at: iso(72),
      },
      {
        id: DEMO_MEMBER_TON,
        trip_id: DEMO_TRIP_ID,
        user_id: "00000000-0000-4000-8000-00000000a002",
        pending_user_id: null,
        nickname: "ต้น",
        promptpay_id: "0820000002",
        payee_name: "ต้นกล้า ว.",
        created_at: iso(71),
      },
      {
        id: DEMO_MEMBER_PRAE,
        trip_id: DEMO_TRIP_ID,
        user_id: "00000000-0000-4000-8000-00000000a003",
        pending_user_id: null,
        nickname: "แพร",
        promptpay_id: "0830000003",
        payee_name: "แพรวา ค.",
        created_at: iso(70),
      },
      {
        id: DEMO_MEMBER_JAY,
        trip_id: DEMO_TRIP_ID,
        user_id: "00000000-0000-4000-8000-00000000a004",
        pending_user_id: null,
        nickname: "เจ",
        promptpay_id: "0840000004",
        payee_name: "เจตน์ พ.",
        created_at: iso(69),
      },
    ],
    expenses: [
      {
        id: "00000000-0000-4000-8000-00000000e001",
        trip_id: DEMO_TRIP_ID,
        title: "ค่าที่พักนิมมาน 2 คืน",
        amount: 240_000,
        paid_by: DEMO_MEMBER_TON,
        split_mode: "equal",
        split: {
          [DEMO_MEMBER_MINT]: 1,
          [DEMO_MEMBER_TON]: 1,
          [DEMO_MEMBER_PRAE]: 1,
          [DEMO_MEMBER_JAY]: 1,
        },
        spent_at: iso(48),
        deleted: false,
        version: 1,
        created_by: DEMO_USER_MINT,
        updated_by: DEMO_USER_MINT,
        created_at: iso(48),
        updated_at: iso(48),
      },
      {
        id: "00000000-0000-4000-8000-00000000e002",
        trip_id: DEMO_TRIP_ID,
        title: "ค่ารถเช่า + น้ำมัน",
        amount: 140_000,
        paid_by: DEMO_MEMBER_PRAE,
        split_mode: "equal",
        split: {
          [DEMO_MEMBER_MINT]: 1,
          [DEMO_MEMBER_TON]: 1,
          [DEMO_MEMBER_PRAE]: 1,
          [DEMO_MEMBER_JAY]: 1,
        },
        spent_at: iso(34),
        deleted: false,
        version: 1,
        created_by: DEMO_USER_MINT,
        updated_by: DEMO_USER_MINT,
        created_at: iso(34),
        updated_at: iso(34),
      },
      {
        id: "00000000-0000-4000-8000-00000000e003",
        trip_id: DEMO_TRIP_ID,
        title: "ขันโตกมื้อเย็น",
        amount: 100_000,
        paid_by: DEMO_MEMBER_MINT,
        split_mode: "weights",
        split: {
          [DEMO_MEMBER_MINT]: 1,
          [DEMO_MEMBER_TON]: 1.5,
          [DEMO_MEMBER_PRAE]: 1,
          [DEMO_MEMBER_JAY]: 1.5,
        },
        spent_at: iso(28),
        deleted: false,
        version: 1,
        created_by: DEMO_USER_MINT,
        updated_by: DEMO_USER_MINT,
        created_at: iso(28),
        updated_at: iso(28),
      },
      {
        id: "00000000-0000-4000-8000-00000000e004",
        trip_id: DEMO_TRIP_ID,
        title: "คาเฟ่ดอยสุเทพ",
        amount: 48_000,
        paid_by: DEMO_MEMBER_JAY,
        split_mode: "exact",
        split: {
          [DEMO_MEMBER_MINT]: 14_000,
          [DEMO_MEMBER_TON]: 12_000,
          [DEMO_MEMBER_PRAE]: 10_000,
          [DEMO_MEMBER_JAY]: 12_000,
        },
        spent_at: iso(24),
        deleted: false,
        version: 1,
        created_by: DEMO_USER_MINT,
        updated_by: DEMO_USER_MINT,
        created_at: iso(24),
        updated_at: iso(24),
      },
      {
        id: "00000000-0000-4000-8000-00000000e005",
        trip_id: DEMO_TRIP_ID,
        title: "ของฝากตลาดวโรรส",
        amount: 52_000,
        paid_by: DEMO_MEMBER_PRAE,
        split_mode: "exact",
        split: {
          [DEMO_MEMBER_MINT]: 18_000,
          [DEMO_MEMBER_TON]: 12_000,
          [DEMO_MEMBER_PRAE]: 10_000,
          [DEMO_MEMBER_JAY]: 12_000,
        },
        spent_at: iso(6),
        deleted: false,
        version: 1,
        created_by: DEMO_USER_MINT,
        updated_by: DEMO_USER_MINT,
        created_at: iso(6),
        updated_at: iso(6),
      },
    ],
    payments: [
      {
        id: "00000000-0000-4000-8000-00000000p001",
        trip_id: DEMO_TRIP_ID,
        from_member: DEMO_MEMBER_JAY,
        to_member: DEMO_MEMBER_MINT,
        amount: 20_000,
        status: "claimed",
        source: "slip",
        slip: {
          amount: 200,
          dateTime: iso(2),
          receiverName: "มินตรา ส.",
          receiverLast4: "0001",
          bank: "KBANK",
          referenceHash: "demo-ref-001",
          confidence: 0.96,
          reasons: [],
        },
        created_by: "00000000-0000-4000-8000-00000000a004",
        decided_by: null,
        created_at: iso(2),
        decided_at: null,
      },
    ],
    userId: DEMO_USER_MINT,
    savedAt: iso(0),
  };
}

function stripPending<T extends { pending?: boolean }>(row: T): Omit<T, "pending"> {
  const copy = { ...row };
  delete copy.pending;
  return copy;
}

/** Applies one Op cleanly to an in-memory demo Snapshot using the real overlay reducer. */
export function applyDemoOp(snap: Snapshot, op: Op): Snapshot {
  const now = new Date().toISOString();
  const nextView = overlay(snap, [{ seq: 1, tripId: snap.trip.id, op, queuedAt: now }]);

  return {
    trip: nextView.trip,
    members: nextView.members.map(stripPending),
    expenses: nextView.expenses.map(stripPending).map((e) => {
      if (op.kind === "save_expense" && e.id === op.expense.id) return { ...e, version: (e.version || 0) + 1 };
      if (op.kind === "delete_expense" && e.id === op.id) return { ...e, version: (e.version || 0) + 1 };
      return e;
    }),
    payments: nextView.payments.map(stripPending).map((p) => {
      if (op.kind === "decide_payment" && p.id === op.id) {
        return { ...p, decided_by: snap.userId, decided_at: now };
      }
      if (op.kind === "record_payment" && p.id === op.payment.id && p.status === "confirmed") {
        return { ...p, decided_by: snap.userId, decided_at: now };
      }
      return p;
    }),
    userId: snap.userId,
    savedAt: now,
  };
}

export class DemoTripStore implements TripController {
  private snap: Snapshot;
  private listeners = new Set<() => void>();
  state: TripState;

  constructor(initial = createDemoSnapshot()) {
    this.snap = initial;
    this.state = this.buildState(initial, []);
  }

  private buildState(snap: Snapshot, errors: string[]): TripState {
    const view = overlay(snap, []);
    return {
      status: "ready",
      view,
      userId: snap.userId,
      me: view.members.find((m) => m.user_id === snap.userId) ?? null,
      online: true,
      live: true,
      queued: 0,
      conflicts: [],
      errors,
      lastSyncedAt: snap.savedAt,
    };
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getState = () => this.state;

  private commit(snap: Snapshot, errors = this.state.errors) {
    this.snap = snap;
    this.state = this.buildState(snap, errors);
    for (const fn of this.listeners) fn();
  }

  async do(op: Op) {
    this.commit(applyDemoOp(this.snap, op));
  }

  async refresh() {}

  dismissConflict() {}

  dismissError(i: number) {
    this.commit(this.snap, this.state.errors.filter((_, j) => j !== i));
  }

  async admin(fn: "set_trip_locked" | "rotate_invite" | "remove_member" | "decide_claim", args: Record<string, unknown>) {
    if (fn === "set_trip_locked") {
      this.commit({ ...this.snap, trip: { ...this.snap.trip, locked: Boolean(args.p_locked) } });
      return null;
    }
    if (fn === "rotate_invite") {
      const code = `demo${Math.random().toString(36).slice(2, 8)}`;
      this.commit({ ...this.snap, trip: { ...this.snap.trip, invite_code: code } });
      return null;
    }
    if (fn === "remove_member") {
      const id = String(args.p_member ?? "");
      const used =
        this.snap.expenses.some((e) => e.paid_by === id || id in e.split) ||
        this.snap.payments.some((p) => p.from_member === id || p.to_member === id);
      const members = used
        ? this.snap.members.map((m) =>
            m.id === id ? { ...m, user_id: null, pending_user_id: null, promptpay_id: null, payee_name: null } : m,
          )
        : this.snap.members.filter((m) => m.id !== id);
      this.commit({ ...this.snap, members });
      return null;
    }
    return null;
  }

  async deleteTrip() {
    return "ในโหมดทดลองเล่น กดปุ่ม “รีเซ็ต” ด้านบนเพื่อเริ่มตัวอย่างใหม่ได้ครับ";
  }

  reset() {
    this.commit(createDemoSnapshot(), []);
  }
}

export function useDemoTrip(): [TripState, DemoTripStore] {
  const store = useMemo(() => new DemoTripStore(), []);
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  return [state, store];
}
