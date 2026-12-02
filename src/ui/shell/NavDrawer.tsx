"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type Ref, useEffect, useId, useRef } from "react";
import { cn } from "@/lib/utils";
import { AWAITING_HYDRATION_CLASS, useIsHydrated } from "@/ui/hooks/use-is-hydrated";
import { useIsNarrow } from "@/ui/hooks/use-is-narrow";
import { ExitIcon } from "@/ui/icons/ExitIcon";
import { messages } from "@/ui/messages";
import { useOverlay } from "@/ui/overlay/OverlayProvider";
import { ThemeSwitch } from "@/ui/theme/ThemeSwitch";
import { isCurrentLink } from "./current-link";
import type { MainNavLink } from "./MainNav";

const t = messages.nav;

const FOCUSABLE_SELECTOR = "a[href], button:not(:disabled)";
// The drawer and its backdrop start under the header: the bar, and the demo band below it.
const TOP_CLASS = "top-14";
const TOP_WITH_BAND_CLASS = "top-23";
const MOTION_CLASS = "duration-280 ease-[cubic-bezier(.4,0,.2,1)] motion-reduce:transition-none";
const ROW_CLASS = "flex h-14 items-center gap-3 px-5 outline-none focus-visible:bg-accent";

/** Moves focus round the menu button and the drawer's controls, in that order. */
function keepFocusInside(event: KeyboardEvent, button: HTMLElement, drawer: HTMLElement) {
  const focusables = [button, ...drawer.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)];
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  if (!focusables.some((element) => element === active)) {
    event.preventDefault();
    first?.focus();
  } else if (event.shiftKey && active === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first?.focus();
  }
}

export type DrawerAccount = {
  email: string;
  signOut: () => Promise<void>;
};

export type NavDrawerProps = {
  links: readonly MainNavLink[];
  /** Absent in the demo. */
  account?: DrawerAccount;
  /** Whether the demo band sits under the header bar. */
  hasBand: boolean;
};

/**
 * The menu button and the drawer it opens, on narrow only: the navigation, the
 * theme switch and the account. While it is open, focus stays within it and
 * the menu button, and the page behind does not scroll. It is an overlay, so
 * opening it closes a read-only explanation, and opening one closes it.
 */
export function NavDrawer({ links, account, hasBand }: NavDrawerProps) {
  const pathname = usePathname();
  const { isOpen: isOverlayOpen, open, close } = useOverlay();
  const isNarrow = useIsNarrow();
  const isHydrated = useIsHydrated();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const drawerId = useId();
  const isOpen = isOverlayOpen && isNarrow;

  // Leaving the page or the narrow range closes it for good: coming back does not reopen it.
  useEffect(() => close, [pathname, isNarrow, close]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    drawerRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)?.focus();
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        close();
        buttonRef.current?.focus();
      } else if (event.key === "Tab" && buttonRef.current && drawerRef.current) {
        keepFocusInside(event, buttonRef.current, drawerRef.current);
      }
    }
    function handleClick({ target }: MouseEvent) {
      // Even a link to the page already shown.
      if (target instanceof Element && target.closest("a[href]") !== null) {
        close();
        buttonRef.current?.focus();
      }
    }
    // The header only closes the drawer, its logo included; its buttons keep their own actions.
    function handleHeaderClick(event: MouseEvent) {
      const { target } = event;
      const drawer = drawerRef.current;
      if (
        target instanceof Element &&
        drawer !== null &&
        !drawer.contains(target) &&
        drawer.closest("header")?.contains(target) &&
        target.closest("button") === null
      ) {
        event.preventDefault();
        close();
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("click", handleClick);
    // Before the logo's link sees the click, so it does not navigate.
    document.addEventListener("click", handleHeaderClick, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("click", handleClick);
      document.removeEventListener("click", handleHeaderClick, true);
    };
  }, [isOpen, close]);

  function handleClose() {
    close();
    buttonRef.current?.focus();
  }

  function handleMenuClick() {
    if (isOpen) {
      handleClose();
    } else {
      open();
    }
  }

  return (
    <div className="medium:hidden">
      <MenuButton
        ref={buttonRef}
        isOpen={isOpen}
        drawerId={drawerId}
        isDisabled={!isHydrated}
        onClick={handleMenuClick}
      />
      <div
        aria-hidden
        // Has no role or name to be found by: it is only something to tap.
        data-testid="nav-drawer-backdrop"
        onClick={handleClose}
        className={cn(
          "fixed inset-x-0 bottom-0 bg-black/38 transition-opacity dark:bg-black/60",
          MOTION_CLASS,
          hasBand ? TOP_WITH_BAND_CLASS : TOP_CLASS,
          isOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <div
        ref={drawerRef}
        id={drawerId}
        role="dialog"
        aria-label={t.menu.drawer}
        // Out of the way while closed; `invisible` alone would wait for the slide to end.
        aria-hidden={!isOpen}
        inert={!isOpen}
        className={cn(
          "fixed right-0 bottom-0 flex w-[min(320px,86vw)] flex-col overflow-y-auto border-l bg-card shadow-[-16px_0_40px_rgb(0_0_0/.35)]",
          MOTION_CLASS,
          hasBand ? TOP_WITH_BAND_CLASS : TOP_CLASS,
          // Visible at once on opening, so focus can move in; hidden only once it has slid out.
          isOpen
            ? "visible translate-x-0 transition-[translate]"
            : "invisible translate-x-[105%] transition-[translate,visibility]",
        )}
      >
        <nav aria-label={t.label} className="flex flex-col py-3">
          {links.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={isCurrentLink(pathname, href) ? "page" : undefined}
              className={cn(
                ROW_CLASS,
                "font-display text-[22px] font-medium aria-[current=page]:font-bold aria-[current=page]:shadow-[inset_3px_0_0_var(--primary)]",
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div aria-hidden className="mx-5 h-px bg-border" />
        <div className={cn(ROW_CLASS, "justify-between text-base")}>
          {/* The switch names itself; this is the same name, for the eye. */}
          <span aria-hidden>{t.darkTheme}</span>
          <ThemeSwitch />
        </div>
        {account !== undefined && <AccountSection {...account} />}
      </div>
    </div>
  );
}

type MenuButtonProps = {
  ref: Ref<HTMLButtonElement>;
  isOpen: boolean;
  drawerId: string;
  isDisabled: boolean;
  onClick: () => void;
};

/** A circle in the logo colour holding two lines, which turn into an X while the drawer is open. */
function MenuButton({ ref, isOpen, drawerId, isDisabled, onClick }: MenuButtonProps) {
  const lineClass = cn(
    "absolute h-0.5 rounded-full bg-header transition-[translate,rotate,width,left]",
    MOTION_CLASS,
  );

  return (
    <button
      ref={ref}
      type="button"
      aria-label={isOpen ? t.menu.close : t.menu.open}
      aria-expanded={isOpen}
      aria-controls={drawerId}
      disabled={isDisabled}
      onClick={onClick}
      className={cn(
        "relative block size-11 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        isDisabled && AWAITING_HYDRATION_CLASS,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute top-1 left-1 size-9 rounded-full bg-primary transition-[rotate]",
          MOTION_CLASS,
          isOpen && "rotate-90",
        )}
      />
      <span
        aria-hidden
        className={cn(lineClass, "top-4.5 left-3.5 w-4", isOpen && "translate-y-0.75 rotate-45")}
      />
      <span
        aria-hidden
        className={cn(
          lineClass,
          "top-6",
          isOpen ? "left-3.5 w-4 -translate-y-0.75 -rotate-45" : "left-5 w-2.5",
        )}
      />
    </button>
  );
}

type AccountSectionProps = DrawerAccount;

function AccountSection({ email, signOut }: AccountSectionProps) {
  return (
    <div className="mt-auto border-t pt-3 pb-5">
      <p className="px-5 pt-1 pb-0.5 text-[13px] break-all text-muted-foreground">
        {t.signedInAs(email)}
      </p>
      <form action={signOut}>
        <button type="submit" className={cn(ROW_CLASS, "w-full text-base font-semibold")}>
          <ExitIcon className="size-5.5" />
          {t.signOut}
        </button>
      </form>
    </div>
  );
}
