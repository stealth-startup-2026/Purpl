import { SiteAndProduct } from "./SiteAndProduct";

/*
 * Preview tile for MAXe (client work, live at maxe.com.au): a finished wall
 * from the home page's own footage. On hover it flies apart into its crate and
 * builds itself again.
 *
 * The earlier tile, five spaces in one run, is kept in MaxePreview.tsx: swap
 * the two in projects.tsx to go back to it.
 */
export function MaxeSitePreview() {
  return (
    <SiteAndProduct
      still="/projects/maxe/thumb-wall.webp"
      clip="/projects/maxe/thumb-build.mp4"
      page="/projects/maxe/thumb-page.webp"
      product={{ src: "/projects/maxe/thumb-product.webp", width: 702, height: 900 }}
      logo={{ src: "/projects/maxe/logo.png", width: 366, height: 80 }}
    />
  );
}
