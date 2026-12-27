import { SiteOnMonitor } from "./SiteOnMonitor";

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
    <SiteOnMonitor
      still="/projects/framed/thumb-frame.webp"
      clip="/projects/framed/thumb-walk.mp4"
      page="/projects/framed/thumb-page.webp"
      headline="/projects/framed/thumb-headline.webp"
    />
  );
}
