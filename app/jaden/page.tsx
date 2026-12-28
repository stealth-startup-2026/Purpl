import { BusinessCard, cardMetadata, cardViewport } from "@/components/card/BusinessCard";
import { cards } from "@/components/card/cards";

export const metadata = cardMetadata(cards.jaden);
export const viewport = cardViewport;

export default function JadenCardPage() {
  return <BusinessCard card={cards.jaden} />;
}
