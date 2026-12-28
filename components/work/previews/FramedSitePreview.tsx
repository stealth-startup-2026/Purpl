import { SiteAndProduct } from "./SiteAndProduct";

/*
 * Preview tile for Framed (client work, live at maxe.com.au/framed): the
 * footwear room of its walkthrough, looking through the archway to the next.
 * On hover it takes the whole route the page does as you scroll: on through the
 * arch and out to the courtyard, then in again from the picture frame at the
 * start. The clip is the live page's own scene, recorded without its text.
 *
 * The earlier tile, a framed print beside the finishes, is kept in
 * FramedPreview.tsx: swap the two in projects.tsx to go back to it.
 */
export function FramedSitePreview() {
  return (
    <SiteAndProduct
      still="/projects/framed/thumb-arch.webp"
      clip="/projects/framed/thumb-walkthrough.mp4"
      page="/projects/framed/thumb-page.webp"
      product={{ src: "/projects/framed/thumb-product.webp", width: 880, height: 979 }}
      logo={{ src: "/projects/framed/wordmark.svg", width: 555, height: 68 }}
    />
  );
}
