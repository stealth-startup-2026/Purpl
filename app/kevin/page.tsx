import { BusinessCard, cardMetadata, cardViewport } from "@/components/card/BusinessCard";
import { cards } from "@/components/card/cards";

export const metadata = cardMetadata(cards.kevin);
export const viewport = cardViewport;

export default function KevinCardPage() {
  return <BusinessCard card={cards.kevin} />;
}
