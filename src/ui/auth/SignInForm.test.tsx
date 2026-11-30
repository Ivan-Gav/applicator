import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  MagicLinkRequestStatus,
  type MagicLinkRequestOutcome,
  SignInFailureReason,
} from "@/domain/user/model";
import { messages } from "@/ui/messages";
import { SignInForm } from "./SignInForm";

const t = messages.signIn;
const REDIRECT_TO = "/applications";

function renderForm(
  outcome: MagicLinkRequestOutcome = { status: MagicLinkRequestStatus.Sent },
  failureMessage: string | null = null,
) {
  const mockRequestMagicLink = vi.fn<
    (redirectTo: string | null, input: { email: string }) => Promise<MagicLinkRequestOutcome>
  >(() => Promise.resolve(outcome));
  render(
    <SignInForm
      redirectTo={REDIRECT_TO}
      requestMagicLink={mockRequestMagicLink}
      failureMessage={failureMessage}
    />,
  );
  return { mockRequestMagicLink, user: userEvent.setup() };
}

function getEmailField() {
  return screen.getByRole("textbox", { name: t.emailLabel });
}

function getSubmitButton() {
  return screen.getByRole("button", { name: t.submit });
}

describe("SignInForm", () => {
  it("has a labelled email field and a submit button", () => {
    renderForm();

    expect(screen.getByRole("heading", { level: 1, name: t.title })).toBeVisible();
    expect(getEmailField()).toBeVisible();
    expect(getSubmitButton()).toBeVisible();
  });

  it("shows the callback failure message when given one", () => {
    const message = t.failure[SignInFailureReason.VerifierMissing];
    renderForm({ status: MagicLinkRequestStatus.Sent }, message);

    expect(screen.getByRole("alert", { name: t.failureTitle })).toHaveTextContent(message);
  });

  it("rejects an invalid address without calling the server", async () => {
    const { mockRequestMagicLink, user } = renderForm();

    await user.type(getEmailField(), "not-an-address");
    await user.click(getSubmitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(t.invalidEmail);
    expect(getEmailField()).toHaveAccessibleDescription(t.invalidEmail);
    expect(mockRequestMagicLink).not.toHaveBeenCalled();
  });

  it("switches to the inbox state naming the address after a successful request", async () => {
    const { mockRequestMagicLink, user } = renderForm();

    await user.type(getEmailField(), "ivan@example.com");
    await user.click(getSubmitButton());

    expect(await screen.findByRole("heading", { level: 1, name: t.inbox.title })).toBeVisible();
    expect(screen.getByText("ivan@example.com")).toBeVisible();
    expect(mockRequestMagicLink).toHaveBeenCalledWith(REDIRECT_TO, { email: "ivan@example.com" });
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("sends again to the same address from the inbox state", async () => {
    const { mockRequestMagicLink, user } = renderForm();

    await user.type(getEmailField(), "ivan@example.com");
    await user.click(getSubmitButton());
    await user.click(await screen.findByRole("button", { name: t.inbox.sendAgain }));

    expect(await screen.findByRole("status")).toHaveTextContent(t.inbox.resent);
    expect(mockRequestMagicLink).toHaveBeenCalledTimes(2);
    expect(mockRequestMagicLink).toHaveBeenLastCalledWith(REDIRECT_TO, {
      email: "ivan@example.com",
    });
  });

  it("returns to the form with the address prefilled to fix a typo", async () => {
    const { user } = renderForm();

    await user.type(getEmailField(), "ivan@exmaple.com");
    await user.click(getSubmitButton());
    await user.click(await screen.findByRole("button", { name: t.inbox.useDifferentAddress }));

    expect(await screen.findByRole("textbox", { name: t.emailLabel })).toHaveValue(
      "ivan@exmaple.com",
    );
    expect(screen.getByRole("heading", { level: 1, name: t.title })).toBeVisible();
  });

  it("surfaces the wait when the address is rate limited", async () => {
    const { user } = renderForm({
      status: MagicLinkRequestStatus.RateLimited,
      retryAfterSeconds: 30,
    });

    await user.type(getEmailField(), "ivan@example.com");
    await user.click(getSubmitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(t.rateLimited(30));
    expect(getSubmitButton()).toBeEnabled();
  });

  it("tells the user when sign-in is unavailable", async () => {
    const { user } = renderForm({ status: MagicLinkRequestStatus.Unavailable });

    await user.type(getEmailField(), "ivan@example.com");
    await user.click(getSubmitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      t.failure[SignInFailureReason.Unavailable],
    );
  });
});
