import { ArrowUpRight, Linkedin, Mail, MapPin, type LucideIcon } from "lucide-react";
import { ContentPage } from "@/components/brand/ContentPage";
import { NextLinks } from "@/components/brand/NextLinks";
import page from "@/components/brand/ContentPage.module.css";
import styles from "./contact.module.css";

export const metadata = {
  title: "contact · purpl",
  description: "Get in touch with purpl solutions — a Sydney-based dev studio. We're taking on new clients.",
};

const channels: { Icon: LucideIcon; value: string; label: string; href?: string }[] = [
  { Icon: Mail, value: "contact@purpl.au", label: "email", href: "mailto:contact@purpl.au?subject=Hi" },
  { Icon: Linkedin, value: "purpl solutions", label: "LinkedIn", href: "https://www.linkedin.com/company/purplsolutions" },
  { Icon: MapPin, value: "Sydney, Australia", label: "based in" },
];

export default function ContactPage() {
  return (
    <ContentPage title="contact" wide>
      <p className={page.contactIntro}>For work, collaborations, or general inquiries, find us here.</p>
      <div className={styles.sheet}>
        <div className={styles.channels}>
          {channels.map(({ Icon, value, label, href }) => {
            const content = (
              <>
                <span className={styles.label}><Icon size={20} strokeWidth={1.6} aria-hidden="true" />{label}</span>
                <strong>{value}</strong>
              </>
            );
            return href ? (
              <a
                key={value}
                href={href}
                className={styles.channel}
                {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              >
                {content}
                <ArrowUpRight className={styles.arrow} size={24} strokeWidth={1.4} aria-hidden="true" />
              </a>
            ) : (
              <div key={value} className={styles.channel}>{content}</div>
            );
          })}
        </div>

        <NextLinks links={[{ label: "see our work", href: "/#folder-projects" }, { label: "about us", href: "/about" }]} />
      </div>
    </ContentPage>
  );
}
