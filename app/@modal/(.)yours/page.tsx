import { notFound } from "next/navigation";
import { YourSheet } from "@/components/work/YourSheet";
import { UPGRADES } from "@/lib/upgrades";

// The same sheet over the folder, when its card is pressed.
export default function Page() {
  if (!UPGRADES.yours) notFound();
  return <YourSheet />;
}
