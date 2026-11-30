import Link from "next/link";
import type { ReactNode } from "react";
import { IconTooltip } from "@/ui/IconTooltip";
import { ExitIcon } from "@/ui/icons/ExitIcon";
import { Button } from "@/ui/kit/button";
import { messages } from "@/ui/messages";
import { ThemeSwitch } from "@/ui/theme/ThemeSwitch";
import { Brand, BrandSize } from "./Brand";
import { MainNav, type MainNavLink } from "./MainNav";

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

export function AppHeader({ homeHref, navLinks, account, band }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b bg-header">
      <div className="flex h-15 items-center justify-between gap-5 px-4 sm:px-6">
        <div className="flex items-center gap-4 sm:gap-9">
          {homeHref === undefined ? (
            <Brand size={BrandSize.Header} />
          ) : (
            <Link href={homeHref} className="flex">
              <Brand size={BrandSize.Header} />
            </Link>
          )}
          {navLinks !== undefined && <MainNav links={navLinks} />}
        </div>
        <div className="flex items-center gap-3.5">
          {account !== undefined && <AccountControls {...account} />}
          <ThemeSwitch />
        </div>
      </div>
      {band}
    </header>
  );
}

type AccountControlsProps = HeaderAccount;

function AccountControls({ email, signOut }: AccountControlsProps) {
  return (
    <>
      <span className="hidden text-[13px] text-muted-foreground sm:inline">{email}</span>
      <form action={signOut}>
        <IconTooltip label={messages.nav.signOut}>
          <Button
            type="submit"
            variant="ghost"
            size="icon"
            aria-label={messages.nav.signOut}
            className="rounded-full hover:bg-accent dark:hover:bg-accent"
          >
            <ExitIcon className="size-5.5" />
          </Button>
        </IconTooltip>
      </form>
    </>
  );
}
