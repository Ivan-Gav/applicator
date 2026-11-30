import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { messages } from "@/ui/messages";
import { AppHeader, type AppHeaderProps } from "./AppHeader";

vi.mock("next/navigation", () => ({ usePathname: () => "/list" }));

function showHeader(props: Partial<AppHeaderProps> = {}) {
  render(
    <AppHeader
      homeHref="/list"
      navLinks={[{ href: "/list", label: messages.nav.applications }]}
      account={{ email: "jane@example.com", signOut: vi.fn() }}
      {...props}
    />,
  );
  return screen.getByRole("banner");
}

describe("AppHeader", () => {
  it("names the app, the signed-in user and the current section", () => {
    const header = showHeader();

    expect(within(header).getByRole("link", { name: messages.app.name })).toHaveAttribute(
      "href",
      "/list",
    );
    expect(header).toHaveTextContent("jane@example.com");
    expect(
      within(within(header).getByRole("navigation", { name: messages.nav.label })).getByRole(
        "link",
        { name: messages.nav.applications },
      ),
    ).toHaveAttribute("aria-current", "page");
  });

  it("offers sign-out and the theme by name, though both show only an icon", () => {
    const header = showHeader();

    expect(within(header).getByRole("button", { name: messages.nav.signOut })).toHaveAttribute(
      "type",
      "submit",
    );
    expect(within(header).getByRole("switch", { name: messages.nav.darkTheme })).toBeVisible();
  });

  it("shows only the app's name, not as a link, and the theme on the page the logo would lead to", () => {
    const header = showHeader({ homeHref: undefined, navLinks: undefined, account: undefined });

    expect(header).toHaveTextContent(messages.app.name);
    expect(within(header).queryByRole("link")).not.toBeInTheDocument();
    expect(within(header).queryByRole("navigation")).not.toBeInTheDocument();
    expect(
      within(header).queryByRole("button", { name: messages.nav.signOut }),
    ).not.toBeInTheDocument();
    expect(header).not.toHaveTextContent("jane@example.com");
    expect(within(header).getByRole("switch", { name: messages.nav.darkTheme })).toBeVisible();
  });

  it("holds the band under the bar, inside the header", () => {
    const header = showHeader({ band: <p>Band</p> });

    expect(within(header).getByText("Band")).toBeVisible();
  });
});
