"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { messages } from "@/ui/messages";

export type MainNavLink = {
  href: string;
  label: string;
};

export type MainNavProps = {
  links: readonly MainNavLink[];
};

/** A link is current on its own page and on every page below it. */
export function MainNav({ links }: MainNavProps) {
  const pathname = usePathname();

  return (
    <nav aria-label={messages.nav.label}>
      <ul className="flex items-center gap-6">
        {links.map(({ href, label }) => {
          const isCurrent = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={isCurrent ? "page" : undefined}
                className="inline-block border-b-2 border-transparent px-0.5 py-1.5 text-sm font-semibold hover:border-border aria-[current=page]:border-primary"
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
