import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function TripLayout({ children }: { children: ReactNode }) {
  await connection();
  return children;
}
