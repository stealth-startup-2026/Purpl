import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ContentPage } from "@/components/brand/ContentPage";
import { TeamStage, type Member } from "@/components/team/TeamStage";
import styles from "./about.module.css";

export const metadata = {
  title: "about us · purpl",
  description: "purpl solutions is a small Sydney-based dev studio. We find the friction businesses have stopped noticing and build what's actually useful.",
};

const team: Member[] = [
  { head: "violet", name: "violet nwe", href: "https://www.linkedin.com/in/violet-nwe-3125712b3/" },
  { head: "jaden", name: "jaden khuu", href: "https://www.linkedin.com/in/jaden-khuu/" },
  { head: "kevin", name: "kevin hu", href: "https://www.linkedin.com/in/kevin-hu-aus/" },
];

const approach = [
  {
    title: "find the friction",
    body: "by working closely with different businesses and clients, we find the day-to-day friction they've stopped noticing, the workarounds they've come to adopt, and the small inefficiencies that quietly cost them time and money.",
  },
  {
    title: "build what's useful",
    body: "with that knowledge, we propose and build what's actually useful, in whatever form makes sense.",
  },
  {
    title: "stay problem-first",
    body: "we're not tied to a stack or a single industry. we're tied to the problem in front of us, and to the people we're solving it for.",
  },
];

export default function AboutPage() {
  return (
    <ContentPage title="about us" wide>
      <div className={styles.sheet}>
        <section aria-label="The team">
          <TeamStage team={team} />
        </section>

        <div className={styles.statement}>
          <p className={styles.lead}>
            purpl solutions is a small team that believes the hardest part of building software isn&apos;t the building,
            it&apos;s knowing what to build. we fill the gap between knowing what&apos;s needed and knowing what&apos;s
            technically possible.
          </p>
          <section className={styles.approach} aria-label="How we work">
            {approach.map(({ title, body }) => (
              <div key={title} className={styles.step}>
                <h2>{title}</h2>
                <p>{body}</p>
              </div>
            ))}
          </section>
        </div>

        <nav className={styles.next} aria-label="Next">
          <Link href="/#folder-projects">
            see our work <ArrowUpRight size={26} strokeWidth={1.4} aria-hidden="true" />
          </Link>
          <Link href="/contact">
            get in touch <ArrowUpRight size={26} strokeWidth={1.4} aria-hidden="true" />
          </Link>
        </nav>
      </div>
    </ContentPage>
  );
}
