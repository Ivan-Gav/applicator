import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { usePathname } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubNarrowViewport, stubResizableViewport } from "@/test/viewport";
import { messages } from "@/ui/messages";
import { OverlayProvider } from "@/ui/overlay/OverlayProvider";
import { DemoBand } from "@/ui/read-only/DemoBand";
import { ReadOnlyProvider } from "@/ui/read-only/ReadOnlyProvider";
import { NavDrawer } from "./NavDrawer";

vi.mock("next/navigation", () => ({ usePathname: vi.fn() }));

const t = messages.nav;
const EMAIL = "jane@example.com";
const links = [
  { href: "/applications", label: t.applications },
  { href: "/documents", label: t.documents },
  { href: "/dashboard", label: t.dashboard },
];

beforeEach(() => {
  stubNarrowViewport();
  vi.mocked(usePathname).mockReturnValue("/applications");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderDrawer({ isReadOnly = false } = {}) {
  const ui = () => (
    <OverlayProvider>
      <ReadOnlyProvider isReadOnly={isReadOnly} repositoryHref="https://example.com">
        <header>
          <a href="/home">Logo</a>
          {isReadOnly && <DemoBand leave={vi.fn()} />}
          <NavDrawer
            links={links}
            account={isReadOnly ? undefined : { email: EMAIL, signOut: vi.fn() }}
            hasBand={isReadOnly}
          />
        </header>
      </ReadOnlyProvider>
    </OverlayProvider>
  );
  const view = render(ui());

  function goTo(pathname: string) {
    vi.mocked(usePathname).mockReturnValue(pathname);
    view.rerender(ui());
  }

  return { user: userEvent.setup(), goTo };
}

function getMenuButton() {
  return screen.getByRole("button", { name: /menu/i });
}

function queryDrawer() {
  return screen.queryByRole("dialog", { name: t.menu.drawer });
}

async function openDrawer(user: ReturnType<typeof userEvent.setup>) {
  await user.click(getMenuButton());
  const drawer = queryDrawer();
  if (drawer === null) {
    throw new Error("The drawer did not open.");
  }
  return drawer;
}

describe("NavDrawer", () => {
  it("opens from the menu button, which then reads as closing it", async () => {
    const { user } = renderDrawer();
    const button = getMenuButton();

    expect(button).toHaveAccessibleName(t.menu.open);
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(queryDrawer()).not.toBeInTheDocument();

    const drawer = await openDrawer(user);

    expect(button).toHaveAccessibleName(t.menu.close);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAttribute("aria-controls", drawer.id);
    expect(within(drawer).getByRole("link", { name: t.applications })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(drawer).getByRole("switch", { name: t.darkTheme })).toBeInTheDocument();
    expect(drawer).toHaveTextContent(t.signedInAs(EMAIL));
    expect(within(drawer).getByRole("button", { name: t.signOut })).toHaveAttribute(
      "type",
      "submit",
    );
  });

  it("puts focus on the first link when it opens", async () => {
    const { user } = renderDrawer();

    const drawer = await openDrawer(user);

    expect(within(drawer).getByRole("link", { name: t.applications })).toHaveFocus();
  });

  it("closes on Escape and returns focus to the menu button", async () => {
    const { user } = renderDrawer();
    await openDrawer(user);

    await user.keyboard("{Escape}");

    expect(queryDrawer()).not.toBeInTheDocument();
    expect(getMenuButton()).toHaveAttribute("aria-expanded", "false");
    expect(getMenuButton()).toHaveFocus();
  });

  it("closes on a tap on the backdrop and returns focus to the menu button", async () => {
    const { user } = renderDrawer();
    await openDrawer(user);

    await user.click(screen.getByTestId("nav-drawer-backdrop"));

    expect(queryDrawer()).not.toBeInTheDocument();
    expect(getMenuButton()).toHaveFocus();
  });

  it("closes from the menu button and returns focus to it", async () => {
    const { user } = renderDrawer();
    await openDrawer(user);

    await user.click(getMenuButton());

    expect(queryDrawer()).not.toBeInTheDocument();
    expect(getMenuButton()).toHaveFocus();
  });

  it("closes when a link is chosen", async () => {
    const { user } = renderDrawer();
    const drawer = await openDrawer(user);

    await user.click(within(drawer).getByRole("link", { name: t.documents }));

    expect(queryDrawer()).not.toBeInTheDocument();
  });

  it("closes on the logo, which does not navigate meanwhile", async () => {
    const { user } = renderDrawer();
    await openDrawer(user);

    const wasFollowed = fireEvent.click(screen.getByRole("link", { name: "Logo" }));

    expect(wasFollowed).toBe(false);
    expect(queryDrawer()).not.toBeInTheDocument();
    expect(getMenuButton()).toHaveFocus();
    expect(document.documentElement.style.overflow).toBe("");
  });

  it("closes on the empty part of the header", async () => {
    const { user } = renderDrawer();
    await openDrawer(user);

    await user.click(screen.getByRole("banner"));

    expect(queryDrawer()).not.toBeInTheDocument();
    expect(getMenuButton()).toHaveFocus();
  });

  it("stays open while its own theme switch is used", async () => {
    const { user } = renderDrawer();
    const drawer = await openDrawer(user);

    await user.click(within(drawer).getByText(t.darkTheme));

    expect(queryDrawer()).toBeInTheDocument();
  });

  it("stays closed on coming back to the page it was opened on", async () => {
    const { user, goTo } = renderDrawer();
    await openDrawer(user);

    goTo("/documents");
    expect(queryDrawer()).not.toBeInTheDocument();
    goTo("/applications");

    expect(queryDrawer()).not.toBeInTheDocument();
  });

  it("stays closed when the window is widened and narrowed again", async () => {
    const { resize } = stubResizableViewport();
    const { user } = renderDrawer();
    await openDrawer(user);

    act(() => resize(false));
    act(() => resize(true));

    expect(queryDrawer()).not.toBeInTheDocument();
  });

  it("keeps focus within the drawer and the menu button, both ways round", async () => {
    const { user } = renderDrawer();
    const drawer = await openDrawer(user);
    const signOut = within(drawer).getByRole("button", { name: t.signOut });

    // Forward from the last control comes back to the menu button.
    signOut.focus();
    await user.tab();
    expect(getMenuButton()).toHaveFocus();

    // And backward from the menu button goes to the last control.
    await user.tab({ shift: true });
    expect(signOut).toHaveFocus();

    // Forward from the menu button goes into the drawer.
    getMenuButton().focus();
    await user.tab();
    expect(within(drawer).getByRole("link", { name: t.applications })).toHaveFocus();
  });

  it("stops the page behind from scrolling while open", async () => {
    const { user } = renderDrawer();

    await openDrawer(user);
    expect(document.documentElement.style.overflow).toBe("hidden");

    await user.keyboard("{Escape}");
    expect(document.documentElement.style.overflow).toBe("");
  });

  it("does not open on a screen wider than narrow", async () => {
    vi.unstubAllGlobals();
    const { user } = renderDrawer();

    await user.click(getMenuButton());

    expect(queryDrawer()).not.toBeInTheDocument();
  });

  it("shows no account in the demo", async () => {
    const { user } = renderDrawer({ isReadOnly: true });

    const drawer = await openDrawer(user);

    expect(within(drawer).queryByRole("button", { name: t.signOut })).not.toBeInTheDocument();
    expect(drawer).not.toHaveTextContent(EMAIL);
  });

  it("closes when the read-only explanation opens, and the explanation closes when it opens", async () => {
    const { user } = renderDrawer({ isReadOnly: true });
    const explanation = () => screen.queryByRole("dialog", { name: messages.readOnly.title });
    const bandButton = screen.getByRole("button", {
      name: new RegExp(`^${messages.readOnly.band.mode}`),
    });

    await openDrawer(user);
    await user.click(bandButton);

    expect(explanation()).toBeInTheDocument();
    expect(queryDrawer()).not.toBeInTheDocument();

    await openDrawer(user);

    expect(explanation()).not.toBeInTheDocument();
  });
});
