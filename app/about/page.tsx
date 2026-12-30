import { ContentPage } from "@/components/brand/ContentPage";
import { NextLinks } from "@/components/brand/NextLinks";
import { TeamStage, type Member } from "@/components/team/TeamStage";
import styles from "./about.module.css";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata = pageMetadata(
  "/about",
  "about us · purpl",
  "purpl solutions is a small Sydney-based dev studio. We find the friction businesses have stopped noticing and build what's actually useful.",
);

const team: Member[] = [
  { head: "violet", name: "violet nwe", href: "https://www.linkedin.com/in/violet-nwe-3125712b3/" },
  { head: "jaden", name: "jaden khuu", href: "https://www.linkedin.com/in/jaden-khuu/" },
  { head: "kevin", name: "kevin hu", href: "https://www.linkedin.com/in/kevin-hu-aus/" },
];

const approach = [
  {
    title: "find the friction",
    body: "we work closely with you to find the workarounds and small inefficiencies you've stopped noticing, the ones quietly costing you time and money.",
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
            we&apos;re a small team that believes the hardest part of software is knowing what to build. we fill the gap
            between what&apos;s needed and what&apos;s technically possible.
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

        <NextLinks links={[{ label: "see our work", href: "/#folder-projects" }, { label: "get in touch", href: "/contact" }]} />
      </div>
    </ContentPage>
  );
}
