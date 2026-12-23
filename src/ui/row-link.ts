/**
 * A table row's one link: its ::after covers the whole row, which must be
 * `relative`. Controls in the row are lifted above it with
 * {@link ABOVE_ROW_LINK_CLASS}.
 */
export const STRETCHED_ROW_LINK_CLASS =
  "block outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring";

// Lifts a control above the link stretched over the row; while a popover is
// open inside it, above the lifted controls of the other rows too.
export const ABOVE_ROW_LINK_CLASS = "relative z-10 has-data-[slot=popover-content]:z-30";

/** A link that is one cell's content only, the rest of the row left as text. */
export const CELL_LINK_CLASS =
  "rounded-xs outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
