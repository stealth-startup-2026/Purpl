export const YAW_PER_PIXEL = 0.012;
export const PITCH_PER_PIXEL = 0.006;
/** Far enough to look up and down without showing the cut under the shoulders. */
const PITCH_LIMIT = 0.36;

/** Eases up to the limit instead of stopping dead at it. */
export function softLimit(pitch: number) {
  return PITCH_LIMIT * Math.tanh(pitch / PITCH_LIMIT);
}

/** The same facing as `yaw`, within half a turn of `home`. */
export function nearestTurn(yaw: number, home: number) {
  const turn = Math.PI * 2;
  return yaw - Math.round((yaw - home) / turn) * turn;
}
