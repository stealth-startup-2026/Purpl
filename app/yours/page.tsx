import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { YourSheet } from "@/components/work/YourSheet";
import { UPGRADES } from "@/lib/upgrades";

export const metadata: Metadata = {
  title: "yours · purpl",
  robots: { index: false, follow: false },
};

/** The visitor's own sheet, when the address is opened directly or reloaded. */
export default function Page() {
  if (!UPGRADES.yours) notFound();
  return <YourSheet direct />;
}
