import type { Metadata } from "next";

/**
 * A page's title and description, repeated in its share tags. Without them a
 * shared link shows the homepage's words and address. Next replaces the
 * layout's share tags whole, so the fixed ones are repeated here.
 */
export function pageMetadata(path: string, title: string, description: string): Metadata {
  return {
    title,
    description,
    openGraph: { type: "website", siteName: "purpl solutions", title, description, url: path },
    twitter: { card: "summary", title, description },
  };
}
