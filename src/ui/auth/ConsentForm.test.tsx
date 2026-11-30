import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConsentDecision, ConsentFailure } from "@/domain/user/model";
import { messages } from "@/ui/messages";
import { ConsentForm } from "./ConsentForm";

const t = messages.oauthConsent;
const AUTHORIZATION_ID = "authorization-1";
const REDIRECT_URI = "https://claude.ai/api/mcp/auth_callback";

function renderForm(mockDecide = vi.fn().mockResolvedValue(ConsentFailure.Unavailable)) {
  render(
    <ConsentForm
      authorizationId={AUTHORIZATION_ID}
      clientName="Claude"
      redirectUri={REDIRECT_URI}
      decide={mockDecide}
    />,
  );
}

describe("ConsentForm", () => {
  it("names the program, what it may do and where the browser returns", () => {
    renderForm();

    expect(screen.getByRole("heading", { name: t.heading("Claude") })).toBeInTheDocument();
    expect(screen.getByText(t.access)).toBeInTheDocument();
    expect(screen.getByText(REDIRECT_URI)).toBeInTheDocument();
  });

  it.each([
    [t.allow, ConsentDecision.Allow],
    [t.deny, ConsentDecision.Deny],
  ])("passes on %s for the authorization it shows", async (button, decision) => {
    const mockDecide = vi.fn().mockResolvedValue(ConsentFailure.Unavailable);
    renderForm(mockDecide);

    await userEvent.click(screen.getByRole("button", { name: button }));

    expect(mockDecide).toHaveBeenCalledExactlyOnceWith(AUTHORIZATION_ID, decision);
  });

  it("says why the decision was not saved and lets the user try again", async () => {
    renderForm();

    await userEvent.click(screen.getByRole("button", { name: t.allow }));

    expect(await screen.findByText(t.failure[ConsentFailure.Unavailable])).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t.allow })).toBeEnabled();
  });

  it("offers no second decision while the first is saved", async () => {
    renderForm(vi.fn(() => new Promise<ConsentFailure>(() => {})));

    await userEvent.click(screen.getByRole("button", { name: t.deny }));

    expect(screen.getByRole("status")).toHaveTextContent(t.deciding);
    expect(screen.getByRole("button", { name: t.allow })).toBeDisabled();
    expect(screen.getByRole("button", { name: t.deny })).toBeDisabled();
  });
});
