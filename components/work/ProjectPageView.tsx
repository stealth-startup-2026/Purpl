"use client";

import { useRouter } from "next/navigation";
import { ProjectModal } from "./ProjectModal";
import type { Project } from "./projects";

/**
 * Renders a project as a stand-alone page (used by `app/[project]/page.tsx`
 * when the URL is hit directly, not via the work-list interception).
 *
 * Visually identical to the modal: same overlay, same backdrop, same box.
 * The only behavioural difference is close — `router.back()` is safe when
 * the visitor came from elsewhere on the site, but if they landed straight
 * here (e.g. an App Store reviewer clicking a link), we go to the homepage
 * folder rather than leaving them stuck on the page or sending them back to
 * another site. The history's length cannot tell those apart, since it counts
 * other sites' pages too; the referrer can.
 */
export function ProjectPageView({ project }: { project: Project }) {
  const router = useRouter();

  const close = () => {
    const fromHere = document.referrer.startsWith(`${window.location.origin}/`);
    if (fromHere && window.history.length > 1) {
      router.back();
    } else {
      router.push("/#folder-projects");
    }
  };

  return (
    <main>
      <ProjectModal project={project} onClose={close} standalone />
    </main>
  );
}
