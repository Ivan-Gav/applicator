import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { IconTooltip } from "@/ui/IconTooltip";
import { ExitIcon } from "@/ui/icons/ExitIcon";
import { Button } from "@/ui/kit/button";
import { messages } from "@/ui/messages";
import { ThemeSwitch } from "@/ui/theme/ThemeSwitch";
import { Brand, BrandSize } from "./Brand";
import { MainNav, type MainNavLink } from "./MainNav";
import { NavDrawer } from "./NavDrawer";

export type HeaderAccount = {
  email: string;
  signOut: () => Promise<void>;
};

export type AppHeaderProps = {
  /** Where the logo leads; absent on the page it would lead to. */
  homeHref?: string;
  /** Absent on public pages. */
  navLinks?: readonly MainNavLink[];
  /** The signed-in user and sign-out; absent on public pages and in the demo. */
  account?: HeaderAccount;
  /** Full width under the bar, inside the sticky header. */
  band?: ReactNode;
};

/**
 * With navigation, narrow screens get the menu button and drawer in place of
 * the links, the account and the theme switch. Without, the switch stays.
 */
export function AppHeader({ homeHref, navLinks, account, band }: AppHeaderProps) {
  const hasNav = navLinks !== undefined;

  return (
    <header className="sticky top-0 z-40 border-b bg-header">
      <div className="flex h-14 items-center justify-between gap-3 pr-2 pl-4 medium:h-15 medium:gap-5 medium:px-6">
        <div className="flex items-center gap-9">
          {homeHref === undefined ? (
            <Brand size={BrandSize.Header} />
          ) : (
            <Link href={homeHref} className="flex">
              <Brand size={BrandSize.Header} />
            </Link>
          )}
          {hasNav && (
            <div className="max-medium:hidden">
              <MainNav links={navLinks} />
            </div>
          )}
        </div>
        <div
          className={cn("flex items-center gap-3.5 max-medium:pr-2", hasNav && "max-medium:hidden")}
        >
          {account !== undefined && <AccountControls {...account} />}
          <ThemeSwitch />
        </div>
        {hasNav && <NavDrawer links={navLinks} account={account} hasBand={Boolean(band)} />}
      </div>
      {band}
    </header>
  );
}

type AccountControlsProps = HeaderAccount;

// The email shows on wide; the button's name carries it at every width.
function AccountControls({ email, signOut }: AccountControlsProps) {
  return (
    <>
      <span className="text-[13px] text-muted-foreground max-wide:hidden">{email}</span>
      <form action={signOut}>
        <IconTooltip label={messages.nav.signOut}>
          <Button
            type="submit"
            variant="ghost"
            size="icon"
            aria-label={messages.nav.signOutAs(email)}
            className="rounded-full hover:bg-accent max-wide:size-11 dark:hover:bg-accent"
          >
            <ExitIcon className="size-5.5" />
          </Button>
        </IconTooltip>
      </form>
    </>
  );
}
