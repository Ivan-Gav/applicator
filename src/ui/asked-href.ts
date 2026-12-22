/** Marks where a control without an href of its own leads, for {@link findAskedHref}. */
export function buildAskedHrefProps(href: string) {
  return { "data-href": href };
}

const STARTS_OVER_ATTRIBUTE = "data-starts-over";

/** Marks a link to the list without its search, so a search still on its way is dropped. */
export const startsOverProps = { [STARTS_OVER_ATTRIBUTE]: "" };

/** Whether a click is on a link marked with {@link startsOverProps}. */
export function isStartingOver({ target }: Event): boolean {
  return target instanceof Element && target.closest(`[${STARTS_OVER_ATTRIBUTE}]`) !== null;
}

/** Dispatched on the document by a control that leads somewhere only after a pause, such as a date field. */
export const ASKED_HREF_EVENT = "asked-href";

/** Tells the page where a control is about to lead, as a click on a link would. */
export function announceAskedHref(href: string): void {
  document.dispatchEvent(new CustomEvent(ASKED_HREF_EVENT, { detail: href }));
}

/** Where a click, a select's change or an announcement leads in this tab; null when nowhere. */
export function findAskedHref(event: Event): string | null {
  const { target } = event;
  if (event.type === ASKED_HREF_EVENT) {
    return event instanceof CustomEvent && typeof event.detail === "string" ? event.detail : null;
  }
  if (event.type === "change") {
    return target instanceof HTMLSelectElement
      ? (target.selectedOptions[0]?.dataset.href ?? null)
      : null;
  }
  if (
    !(target instanceof Element) ||
    !(event instanceof MouseEvent) ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return null;
  }
  const control = target.closest<HTMLElement>("a[href]:not([target=_blank]), [data-href]");
  return control?.dataset.href ?? control?.getAttribute("href") ?? null;
}
