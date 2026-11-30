import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readAuthorizationId, lookUpAuthorization } from "@/adapters/supabase/auth";
import { AuthUnavailableError } from "@/app/auth/_utils/auth-unavailable-error";
import { getCurrentUser } from "@/app/auth/_utils/current-user";
import { AuthorizationLookupStatus } from "@/domain/user/model";
import { canWrite } from "@/domain/user/rules";
import { ConsentForm } from "@/ui/auth/ConsentForm";
import { ConsentNotice } from "@/ui/auth/ConsentNotice";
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
  const user = await getCurrentUser();
  // Only reachable while the layout is redirecting; that render is discarded.
  if (!user) {
    return null;
  }
  const authorizationId = readAuthorizationId(await searchParams);

  return (
    <div className="flex flex-1 items-center justify-center p-8">
      {canWrite(user) ? (
        <AuthorizationRequest authorizationId={authorizationId} />
      ) : (
        <ConsentNotice title={t.readOnly.title} description={t.readOnly.description} />
      )}
    </div>
  );
}

type AuthorizationRequestProps = {
  authorizationId: string | null;
};

async function AuthorizationRequest({ authorizationId }: AuthorizationRequestProps) {
  if (authorizationId === null) {
    return <UnknownAuthorizationNotice />;
  }
  const lookup = await lookUpAuthorization(authorizationId);
  switch (lookup.status) {
    case AuthorizationLookupStatus.Decided:
      return redirect(lookup.redirectUrl);
    case AuthorizationLookupStatus.Unknown:
      return <UnknownAuthorizationNotice />;
    case AuthorizationLookupStatus.Unavailable:
      throw new AuthUnavailableError();
    case AuthorizationLookupStatus.Pending: {
      const { id, clientName, redirectUri } = lookup.request;
      return (
        <ConsentForm
          authorizationId={id}
          clientName={clientName}
          redirectUri={redirectUri}
          decide={decideConsent}
        />
      );
    }
  }
}

function UnknownAuthorizationNotice() {
  return <ConsentNotice title={t.unknown.title} description={t.unknown.description} />;
}
