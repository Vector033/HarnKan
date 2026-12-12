import { describe, expect, it } from "vitest";
import { settlement } from "./derive";
import { createDemoSnapshot, DemoTripStore } from "./demo-store";

describe("DemoTripStore", () => {
  it("seeds Chiang Mai trip with 4 members, 5 expenses, debt minimization, and 1 awaiting claim", () => {
    const snap = createDemoSnapshot();
    const store = new DemoTripStore(snap);
    const state = store.getState();

    expect(state.status).toBe("ready");
    expect(state.view?.trip.name).toBe("ทริปเชียงใหม่ 3 วัน");
    expect(state.view?.members).toHaveLength(4);
    expect(state.view?.expenses).toHaveLength(5);
    expect(state.me?.nickname).toBe("มิ้นต์");

    const s = settlement(state.view!, state.me!.id);
    expect(s.rawDebtCount).toBe(15);
    expect(s.minTransfers.length).toBeLessThanOrEqual(3);
    expect(s.awaitingMe).toHaveLength(1);
    expect(s.transfers.some((t) => t.from === state.me!.id)).toBe(true);
  });

  it("applies expense, payment, stamp confirmation, and resets cleanly", async () => {
    const store = new DemoTripStore();
    const initial = store.getState().view!;
    const me = store.getState().me!;
    const claim = initial.payments[0];

    await store.do({
      kind: "save_expense",
      expense: {
        id: "00000000-0000-4000-8000-00000000e099",
        trip_id: initial.trip.id,
        title: "ข้าวซอย",
        amount: 40_000,
        paid_by: me.id,
        split_mode: "equal",
        split: Object.fromEntries(initial.members.map((m) => [m.id, 1])),
        spent_at: "2026-12-10T13:00:00.000Z",
      },
      baseVersion: null,
    });
    expect(store.getState().view!.expenses).toHaveLength(6);

    await store.do({ kind: "decide_payment", id: claim.id, decision: "confirmed" });
    expect(store.getState().view!.payments.find((p) => p.id === claim.id)?.status).toBe("confirmed");

    store.reset();
    expect(store.getState().view!.expenses).toHaveLength(5);
    expect(store.getState().view!.payments[0].status).toBe("claimed");
  });
});
