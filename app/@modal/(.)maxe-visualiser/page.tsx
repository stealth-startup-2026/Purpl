import { InterceptedModal } from "@/components/work/InterceptedModal";

// Soft-navigation intercept for /maxe-visualiser. Renders the project modal inside the
// @modal slot when the card is opened from the homepage folder. Direct visits
// (reload, deep link) bypass this and hit app/[project]/page.tsx.
export default function Page() {
  return <InterceptedModal projectId="maxe-visualiser" />;
}
