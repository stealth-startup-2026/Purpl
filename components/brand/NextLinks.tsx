import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import styles from "./NextLinks.module.css";

export function NextLinks({ links }: { links: { label: string; href: string }[] }) {
  return (
    <nav className={styles.next} aria-label="Next">
      {links.map(({ label, href }) => (
        <Link key={href} href={href} className={styles.link}>
          {label} <ArrowUpRight size={26} strokeWidth={1.4} aria-hidden="true" />
        </Link>
      ))}
    </nav>
  );
}
