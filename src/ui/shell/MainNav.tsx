"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { messages } from "@/ui/messages";
import { isCurrentLink } from "./current-link";

export type MainNavLink = {
  href: string;
  label: string;
};

export type MainNavProps = {
  links: readonly MainNavLink[];
};

/** The links in the header bar, from medium up; on narrow they are in the drawer. */
export function MainNav({ links }: MainNavProps) {
  const pathname = usePathname();

  return (
    <nav aria-label={messages.nav.label}>
      <ul className="flex items-center gap-6">
        {links.map(({ href, label }) => {
          const isCurrent = isCurrentLink(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={isCurrent ? "page" : undefined}
                className="inline-flex items-center border-b-2 border-transparent px-0.5 py-1.5 text-sm font-semibold hover:border-border aria-[current=page]:border-primary max-wide:min-h-11"
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
