import type { Metadata } from "next";
import { connection } from "next/server";
import { Settings } from "./settings";

export const metadata: Metadata = { title: "ตั้งค่า" };

export default async function SettingsPage() {
  await connection();
  return <Settings />;
}
