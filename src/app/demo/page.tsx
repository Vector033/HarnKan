"use client";

import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { TripWorkspace } from "@/components/trip/trip-view";
import { useDemoTrip } from "@/lib/trip/demo-store";

export default function DemoPage() {
  const [state, store] = useDemoTrip();

  const banner = (
    <div className="border-b border-line bg-t1/35 px-4 py-2 text-meta text-ink" role="region" aria-label="โหมดทดลองเล่น">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 lg:px-4">
        <p className="min-w-0 font-medium">
          โหมดทดลองเล่น · ข้อมูลจำลองในเบราว์เซอร์ ไม่ต้องสมัครสมาชิก
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => store.reset()}
            className="btn min-h-12 px-3 py-2 text-meta"
            data-testid="demo-reset"
          >
            <RotateCcw className="size-4" strokeWidth={1.75} aria-hidden />
            รีเซ็ต
          </button>
          <Link href="/" className="btn-primary min-h-12 px-3.5 py-2 text-meta whitespace-nowrap">
            สร้างทริปจริง
          </Link>
        </div>
      </div>
    </div>
  );

  return <TripWorkspace state={state} store={store} demoBanner={banner} demoMode />;
}
