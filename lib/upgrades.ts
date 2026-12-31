/**
 * The one switch for the design upgrades. `ON = false` gives the site exactly as
 * it was: nothing below runs, and none of its code or pictures are fetched.
 */
const ON: boolean = true;

export const UPGRADES = {
  /** Faults fixed on the way: the jump to the top, nothing to press, see-through boxes, the first load. */
  base: ON && true,
  /** The pebble is the missing word: "i'd like (clay) a website". */
  blank: ON && true,
  /** The last sheet in the folder is the visitor's own. */
  yours: ON && true,
  /** The render's lights, in the visitor's hands. */
  light: ON && true,
  /** The other side of a project's picture. */
  turn: ON && true,
  /** An online store has a striped awning, and its real jerseys stand off the page. */
  shopfront: ON && true,
  /** The picture on the clay goes into the folder and is the first sheet out. */
  carry: ON && true,
  /** 3D renders: a camera, whose blades open on the render. */
  camera: ON && true,
  /** A 3D planner: a floor folds out of the slab and a side wall stands up, with one chair to place on it. */
  room: ON && true,
  /** The planner is a real room: the picture is the cover it folds out of, and its shelves can be moved. Counts only with `room`. */
  room3d: ON && true,
  /** A website is rolled out, an app is pinched, something else has a thumb's print in it. */
  hands: ON && true,
};
