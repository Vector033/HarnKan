import type { Metadata } from "next";
import { connection } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { Join } from "./join";

const INVITE_CODE_RE = /^[a-z0-9]{6,16}$/i;
const NOINDEX = { index: false, follow: false } as const;

export async function generateMetadata({ params }: PageProps<"/join/[code]">): Promise<Metadata> {
  const { code } = await params;
  const normalized = code.trim().toLowerCase();
  const fallbackTitle = "ชวนเข้าทริป";
  const description = "กดลิงก์เพื่อเข้าทริป จดรายจ่ายและดูสรุปยอดโอนพร้อมเพื่อน ไม่ต้องสมัครสมาชิก";

  if (!INVITE_CODE_RE.test(normalized) || !process.env.SUPABASE_SECRET_KEY) {
    return { title: fallbackTitle, description, robots: NOINDEX };
  }

  try {
    const { data } = await adminClient()
      .from("trips")
      .select("name, locked, invite_expires_at")
      .eq("invite_code", normalized)
      .maybeSingle();

    const active = data && !data.locked && new Date(data.invite_expires_at).getTime() > Date.now();
    const title = active ? `ชวนเข้าทริป “${data.name}”` : fallbackTitle;
    return {
      title,
      description,
      robots: NOINDEX,
      openGraph: {
        title: `${title} · หารกัน`,
        description,
        siteName: "หารกัน",
        type: "website",
        images: [{ url: "/icons/512", width: 512, height: 512, alt: "หารกัน" }],
      },
    };
  } catch {
    return { title: fallbackTitle, description, robots: NOINDEX };
  }
}

export default async function JoinPage() {
  await connection();
  return <Join />;
}
