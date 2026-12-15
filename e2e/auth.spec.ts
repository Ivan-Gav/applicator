import { expect, type Page, test } from "@playwright/test";
import { AFTER_SIGN_IN_ROUTE, routes, buildSignInPath } from "@/app/routes";
import { SignInFailureReason } from "@/domain/user/model";
import { messages } from "@/ui/messages";
import {
  AUTH_STATE_FILE,
  expiredSessionUser,
  formUser,
  fetchMagicLinkCallbackUrl,
  signInWithMagicLink,
  signOutUser,
} from "./support/auth";
import { getSessionCookieName, plantForgedSession } from "./support/session";
import { isAt } from "./support/urls";

const t = messages.signIn;

// Next.js adds its own role="alert" live region for route announcements.
function getFailureAlert(page: Page) {
  return page.getByRole("alert", { name: t.failureTitle });
}

test.describe("with a stored session", () => {
  test.use({ storageState: AUTH_STATE_FILE });

  test("shows the applications page", async ({ page }) => {
    await page.goto(routes.applications);

    await expect(
      page.getByRole("heading", { level: 1, name: messages.applications.title }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: messages.nav.signOut })).toBeVisible();
  });

  test("sends the sign-in page on to the applications page", async ({ page }) => {
    await page.goto(buildSignInPath());

    await expect(page).toHaveURL(isAt(AFTER_SIGN_IN_ROUTE));
    await expect(
      page.getByRole("heading", { level: 1, name: messages.applications.title }),
    ).toBeVisible();
  });
});

test.describe("without a session", () => {
  test("sends the applications page to sign-in, remembering where it was going", {
    tag: "@production-safe",
  }, async ({ page }) => {
    await page.goto(routes.applications);

    await expect(page).toHaveURL(isAt(buildSignInPath({ redirectTo: routes.applications })));
    await expect(page.getByRole("heading", { level: 1, name: t.title })).toBeVisible();
  });

  test("requests a link from the form and arrives signed in", async ({ page }) => {
    await page.goto(buildSignInPath());
    await page.getByRole("textbox", { name: t.emailLabel }).fill(formUser.email);
    await page.getByRole("button", { name: t.submit }).click();

    await expect(page.getByRole("heading", { level: 1, name: t.inbox.title })).toBeVisible();
    await expect(page.getByText(formUser.email, { exact: true })).toBeVisible();

    await page.goto(await fetchMagicLinkCallbackUrl(formUser.email));

    await expect(page).toHaveURL(isAt(AFTER_SIGN_IN_ROUTE));
    await expect(
      page.getByRole("heading", { level: 1, name: messages.applications.title }),
    ).toBeVisible();
    await expect(page.getByText(formUser.email, { exact: true })).toBeVisible();
  });

  test("signing out ends the session for the next request", async ({ page }) => {
    // Own session: signing out revokes it server-side, and the shared
    // storageState must keep working.
    await signInWithMagicLink(page, signOutUser.email);

    await page.getByRole("button", { name: messages.nav.signOut }).click();
    await expect(page).toHaveURL(isAt(buildSignInPath()));

    await page.goto(routes.applications);
    await expect(page).toHaveURL(isAt(buildSignInPath({ redirectTo: routes.applications })));
    await expect(page.getByRole("heading", { level: 1, name: t.title })).toBeVisible();
  });
});

// The proxy never verifies a token, so a forged one that has not expired reaches the page.
test.describe("with a forged session", () => {
  test("sends the applications page to sign-in", { tag: "@production-safe" }, async ({
    page,
    context,
    baseURL,
  }) => {
    await plantForgedSession(context, baseURL, 3600);

    await page.goto(routes.applications);

    await expect(page).toHaveURL(isAt(buildSignInPath({ redirectTo: routes.applications })));
    await expect(page.getByRole("heading", { level: 1, name: t.title })).toBeVisible();
  });
});

// An expired access token with an unknown refresh token: how a revoked or
// long-idle session looks to the proxy.
test.describe("with an expired session", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await plantForgedSession(context, baseURL, -60);
  });

  test("sends the applications page to sign-in, saying why", { tag: "@production-safe" }, async ({
    page,
    context,
  }) => {
    await page.goto(routes.applications);

    await expect(page).toHaveURL(
      isAt(
        buildSignInPath({
          reason: SignInFailureReason.SessionExpired,
          redirectTo: routes.applications,
        }),
      ),
    );
    await expect(getFailureAlert(page)).toContainText(
      t.failure[SignInFailureReason.SessionExpired],
    );
    // Checked by value, not by name: when a page redirects after the proxy has
    // set a cookie, Next.js repeats that cookie on the redirect without its
    // Max-Age, so the browser keeps an empty one behind.
    const sessionCookie = (await context.cookies()).find(
      (cookie) => cookie.name === getSessionCookieName(),
    );
    expect(sessionCookie?.value ?? "").toBe("");
  });

  test("still signs in through a magic link", async ({ page }) => {
    await signInWithMagicLink(page, expiredSessionUser.email);

    await expect(page.getByText(expiredSessionUser.email, { exact: true })).toBeVisible();
  });
});
