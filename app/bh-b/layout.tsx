import type { Metadata } from "next";

/** Private mock. Not linked from the site and not in the sitemap. */
export const metadata: Metadata = {
  title: "Build history, direction B",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
