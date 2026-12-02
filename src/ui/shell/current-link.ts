/** A navigation link is current on its own page and on every page below it. */
export function isCurrentLink(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
