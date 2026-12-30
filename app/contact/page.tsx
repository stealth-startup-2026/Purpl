import { ArrowUpRight, Linkedin, MapPin } from "lucide-react";
import { NextLinks } from "@/components/brand/NextLinks";
import { PortfolioHeader } from "@/components/brand/PortfolioChrome";
import { Enquiry } from "@/components/enquiry/b2/Enquiry";
import enquiry from "@/components/enquiry/b2/Enquiry.module.css";
import { pickProvider } from "@/lib/enquiry/providers";
import styles from "./contact.module.css";

export const metadata = {
  title: "contact · purpl",
  description: "Get in touch with purpl solutions — a Sydney-based dev studio. We're taking on new clients.",
};

/** Lays itself out, because the site's page shell puts a white fade over the foot of the window, where the button is. */
export default function ContactPage() {
  return (
    <div className={enquiry.page} data-purpl-page>
      <PortfolioHeader />
      <main>
        {/* Worked out when the site is built. The form asks the server again once it loads. */}
        <Enquiry canSend={pickProvider().provider !== null} />
        <div className={styles.sheet}>
          <div className={styles.channels}>
            <a href="https://www.linkedin.com/company/purplsolutions" target="_blank" rel="noopener noreferrer" className={styles.channel}>
              <Linkedin size={18} strokeWidth={1.6} aria-hidden="true" />
              <span className={styles.label}>LinkedIn</span>
              <strong>purpl solutions</strong>
              <ArrowUpRight className={styles.arrow} size={20} strokeWidth={1.4} aria-hidden="true" />
            </a>
            <div className={styles.channel}>
              <MapPin size={18} strokeWidth={1.6} aria-hidden="true" />
              <span className={styles.label}>based in</span>
              <strong>Sydney, Australia</strong>
            </div>
          </div>
          <NextLinks links={[{ label: "see our work", href: "/#folder-projects" }, { label: "about us", href: "/about" }]} />
        </div>
      </main>
    </div>
  );
}
