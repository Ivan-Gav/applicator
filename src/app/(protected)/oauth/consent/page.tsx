import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { authorizationIdOf, lookUpAuthorization } from "@/adapters/supabase/auth";
import { AuthUnavailableError } from "@/app/auth/_utils/auth-unavailable-error";
import { currentUser } from "@/app/auth/_utils/current-user";
import { AuthorizationLookupStatus } from "@/domain/user/model";
import { canWrite } from "@/domain/user/rules";
import { ConsentForm, ConsentNotice } from "@/ui/auth/ConsentForm";
import { messages } from "@/ui/messages";
import { decideConsent } from "./actions";

const t = messages.oauthConsent;

export const metadata: Metadata = {
  title: t.title,
};

/**
 * Where Supabase's OAuth server sends the browser to ask the user whether a
 * program, such as an assistant's MCP client, may act as them.
 */
export default async function ConsentPage({ searchParams }: PageProps<"/oauth/consent">) {
  const user = await currentUser();
  // Only reachable while the layout is redirecting; that render is discarded.
  if (!user) {
    return null;
  }

  return (
    <div className="flex flex-1 items-center justify-center p-8">
      {canWrite(user) ? (
        await decision(authorizationIdOf(await searchParams))
      ) : (
        <ConsentNotice title={t.readOnly.title} description={t.readOnly.description} />
      )}
    </div>
  );
}

async function decision(authorizationId: string | null) {
  const unknown = <ConsentNotice title={t.unknown.title} description={t.unknown.description} />;
  if (authorizationId === null) {
    return unknown;
  }
  const lookup = await lookUpAuthorization(authorizationId);
  switch (lookup.status) {
    case AuthorizationLookupStatus.Decided:
      return redirect(lookup.redirectUrl);
    case AuthorizationLookupStatus.Unknown:
      return unknown;
    case AuthorizationLookupStatus.Unavailable:
      throw new AuthUnavailableError();
    case AuthorizationLookupStatus.Pending:
      return (
        <ConsentForm
          clientName={lookup.request.clientName}
          redirectUri={lookup.request.redirectUri}
          decide={decideConsent.bind(null, lookup.request.id)}
        />
      );
  }
}
