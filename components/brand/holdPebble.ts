let holding = 0;

/** Something else is drawing in 3D, so the pebble keeps its last frame. */
export const pebbleHeld = () => holding > 0;

/** Stops the pebble's drawing until the returned function is called. */
export function holdPebble() {
  holding += 1;
  return () => { holding -= 1; };
}
