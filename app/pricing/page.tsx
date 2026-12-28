import { notFound } from "next/navigation";
import { ContentPage } from "@/components/brand/ContentPage";
import { NextLinks } from "@/components/brand/NextLinks";
import styles from "./pricing.module.css";

export const metadata = {
  title: "pricing · purpl",
  robots: { index: false, follow: false },
};

// Draft: the large price is still to be decided.
const tiers = [
  {
    size: "small",
    price: "$1k–5k",
    title: "a website",
    body: "a site for your business that's quick, works well on phones, and is easy to find and get in touch through.",
  },
  {
    size: "medium",
    price: "$10k–25k",
    title: "a website and a custom tool",
    body: "a site plus something built around how you work or sell, like a 3D product configurator, a custom store or a booking system.",
  },
  {
    size: "large",
    price: "from $xxk",
    title: "a full product",
    body: "a web or mobile app designed and built from scratch, with accounts, data and everything behind it.",
  },
];

export default function PricingPage() {
  // Locked until pricing is final: visible in local dev, a 404 once deployed.
  // To launch, remove this and the robots line, link the menu item in
  // StudioIndex, and add /pricing to the sitemap.
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <ContentPage title="pricing" wide>
      <div className={styles.sheet}>
        <p className={styles.lead}>every project is different, so we scope it with you first, then agree on a price.</p>
        <section className={styles.tiers} aria-label="Project sizes">
          {tiers.map(({ size, price, title, body }) => (
            <div key={size} className={styles.tier}>
              <p className={styles.size}>{size}</p>
              <p className={styles.price}>{price}</p>
              <h2>{title}</h2>
              <p className={styles.body}>{body}</p>
            </div>
          ))}
        </section>

        <NextLinks links={[{ label: "get in touch", href: "/contact" }, { label: "see our work", href: "/#folder-projects" }]} />
      </div>
    </ContentPage>
  );
}
