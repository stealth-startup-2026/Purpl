import Link from "next/link";
import { UPGRADES } from "@/lib/upgrades";
import styles from "./ProjectLinks.module.css";

/**
 * The "about us" and "contact" buttons for the open folder. They sit over the
 * grid's first row, or, with `pinned`, stay at the bottom left of the screen.
 */
export function ProjectLinks({ open, pinned = false }: { open: boolean; pinned?: boolean }) {
  return (
    <nav className={styles.links} data-open={open} data-pinned={pinned} data-tall={UPGRADES.base} inert={!open} aria-label="About purpl">
      <Link href="/about">about us</Link>
      <Link href="/contact">contact</Link>
    </nav>
  );
}
