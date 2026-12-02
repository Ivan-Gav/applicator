/**
 * A round, icon-only button or link in a row or card; the icon sets the
 * drawing's size, and below wide the button is a 44px touch target.
 */
export const ICON_BUTTON_CLASS =
  "rounded-full text-muted-foreground hover:bg-muted hover:text-foreground max-wide:size-11 dark:hover:bg-muted";

/** An icon button whose action destroys something. */
export const DESTRUCTIVE_ICON_BUTTON_CLASS = `${ICON_BUTTON_CLASS} hover:text-destructive`;
