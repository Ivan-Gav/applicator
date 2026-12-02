// The widths of the `medium` and `wide` breakpoints in globals.css, for script.
const MEDIUM_MIN_WIDTH_PX = 640;

/** Below `medium`: the narrow range, a phone. */
export const NARROW_MEDIA_QUERY = `(width < ${MEDIUM_MIN_WIDTH_PX}px)`;
