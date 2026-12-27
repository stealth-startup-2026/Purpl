import { SiteAndProduct } from "./SiteAndProduct";

/*
 * Preview tile for Framed (client work, live at maxe.com.au/framed): the
 * picture frame its page opens on. On hover it takes the page's walkthrough,
 * through the frame into the fashion room and on to homewares.
 *
 * The earlier tile, a framed print beside the finishes, is kept in
 * FramedPreview.tsx: swap the two in projects.tsx to go back to it.
 */
export function FramedSitePreview() {
  return (
    <SiteAndProduct
      still="/projects/framed/thumb-frame.webp"
      clip="/projects/framed/thumb-walk.mp4"
      page="/projects/framed/thumb-page.webp"
      headline="/projects/framed/thumb-headline.webp"
      product={{ src: "/projects/framed/thumb-product.webp", width: 880, height: 979 }}
      logo={{ src: "/projects/framed/wordmark.svg", width: 555, height: 68 }}
    />
  );
}
