import { BusinessCard, cardMetadata, cardViewport } from "@/components/card/BusinessCard";
import { cards } from "@/components/card/cards";

export const metadata = cardMetadata(cards.violet);
export const viewport = cardViewport;

export default function VioletCardPage() {
  return <BusinessCard card={cards.violet} />;
}
