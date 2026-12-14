import type { Metadata } from "next";
import { requestMagicLink } from "@/app/auth/actions";
import { SOURCE_REPOSITORY_URL, signInSearchParam } from "@/app/routes";
import { isSignInFailureReason } from "@/domain/user/model";
import { toSameSitePath } from "@/lib/same-site-path";
import { SignInForm } from "@/ui/auth/SignInForm";
import { getSignInFailureMessage } from "@/ui/auth/sign-in-messages";
import { messages } from "@/ui/messages";

export const metadata: Metadata = {
  title: messages.signIn.title,
};

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const params = await searchParams;
  const reason = params[signInSearchParam.reason];
  const failureMessage = isSignInFailureReason(reason) ? getSignInFailureMessage(reason) : null;
  const redirectTo = toSameSitePath(params[signInSearchParam.redirectTo]);

  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <SignInForm
        redirectTo={redirectTo}
        requestMagicLink={requestMagicLink}
        failureMessage={failureMessage}
        repositoryHref={SOURCE_REPOSITORY_URL}
      />
    </main>
  );
}
