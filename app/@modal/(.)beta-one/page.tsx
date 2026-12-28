import { InterceptedModal } from "@/components/work/InterceptedModal";

// Soft-navigation intercept for /beta-one. Renders the project modal inside the
// @modal slot when the user clicks the project's card in the homepage folder. Direct
// visits to /beta-one (reload, deep link) bypass this and hit app/[project]/page.tsx.
export default function Page() {
  return <InterceptedModal projectId="beta-one" />;
}
