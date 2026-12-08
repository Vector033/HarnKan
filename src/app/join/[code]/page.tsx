import type { Metadata } from "next";
import { adminClient } from "@/lib/supabase/admin";
import { Join } from "./join";

export async function generateMetadata({ params }: PageProps<"/join/[code]">): Promise<Metadata> {
  const { code } = await params;
  const fallbackTitle = "ชวนเข้าทริป";
  const description = "กดลิงก์เพื่อเข้าทริป จดรายจ่ายและดูสรุปยอดโอนพร้อมเพื่อน ไม่ต้องสมัครสมาชิก";

  if (!process.env.SUPABASE_SECRET_KEY) {
    return { title: fallbackTitle, description };
  }

  try {
    const { data } = await adminClient()
      .from("trips")
      .select("name, locked, invite_expires_at")
      .eq("invite_code", code.trim().toLowerCase())
      .maybeSingle();

    const active = data && !data.locked && new Date(data.invite_expires_at).getTime() > Date.now();
    const title = active ? `ชวนเข้าทริป “${data.name}”` : fallbackTitle;
    return {
      title,
      description,
      openGraph: {
        title: `${title} · หารกัน`,
        description,
        siteName: "หารกัน",
        type: "website",
        images: [{ url: "/icons/512", width: 512, height: 512, alt: "หารกัน" }],
      },
    };
  } catch {
    return { title: fallbackTitle, description };
  }
}

export default function JoinPage() {
  return <Join />;
}
