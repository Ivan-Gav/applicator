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
const REPOSITORY_HREF = "https://github.com/example/applicator";

function renderForm(
  outcome: MagicLinkRequestOutcome = { status: MagicLinkRequestStatus.Accepted },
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
      repositoryHref={REPOSITORY_HREF}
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
    renderForm({ status: MagicLinkRequestStatus.Accepted }, message);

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

  it("says a link is on its way only if an account exists, and that it creates none", async () => {
    const { user } = renderForm({ status: MagicLinkRequestStatus.Accepted });

    await user.type(getEmailField(), "stranger@example.com");
    await user.click(getSubmitButton());

    expect(
      await screen.findByText(
        (_content, element) =>
          element?.textContent ===
          `${t.inbox.sentToBefore} stranger@example.com${t.inbox.sentToAfter} ${t.inbox.hint}`,
      ),
    ).toBeVisible();
    expect(screen.getByText(t.inbox.noAccounts, { exact: false })).toBeVisible();
    expect(screen.getByRole("link", { name: t.inbox.viewOnGithub })).toHaveAttribute(
      "href",
      REPOSITORY_HREF,
    );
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

  it("surfaces the wait when the network is rate limited", async () => {
    const { user } = renderForm({ status: MagicLinkRequestStatus.RateLimited });

    await user.type(getEmailField(), "ivan@example.com");
    await user.click(getSubmitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(t.rateLimited);
    expect(getSubmitButton()).toBeEnabled();
  });

  it("reports an unavailable sign-in as a failure, not as a link on its way", async () => {
    const { user } = renderForm({ status: MagicLinkRequestStatus.Unavailable });

    await user.type(getEmailField(), "ivan@example.com");
    await user.click(getSubmitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      t.failure[SignInFailureReason.Unavailable],
    );
    expect(screen.queryByText(t.inbox.sentToAfter, { exact: false })).not.toBeInTheDocument();
    expect(screen.queryByText(t.inbox.noAccounts, { exact: false })).not.toBeInTheDocument();
    expect(getEmailField()).toBeVisible();
  });
});
