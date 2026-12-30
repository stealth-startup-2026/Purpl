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
};
