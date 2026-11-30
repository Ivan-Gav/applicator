"use client";

import { useState } from "react";
import { ConsentDecision, type ConsentFailure } from "@/domain/user/model";
import { FailureAlert } from "@/ui/FailureAlert";
import { Button } from "@/ui/kit/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/ui/kit/card";
import { messages } from "@/ui/messages";

const t = messages.oauthConsent;

export type ConsentFormProps = {
  authorizationId: string;
  clientName: string;
  /** Where the browser goes once the user has decided, shown so they know. */
  redirectUri: string;
  /** Records the decision and leaves the page; resolves only with why it could not. */
  decide: (authorizationId: string, decision: ConsentDecision) => Promise<ConsentFailure>;
};

export function ConsentForm({
  authorizationId,
  clientName,
  redirectUri,
  decide,
}: ConsentFormProps) {
  const [isDeciding, setIsDeciding] = useState(false);
  const [failure, setFailure] = useState<ConsentFailure | null>(null);

  async function submitDecision(decision: ConsentDecision) {
    setIsDeciding(true);
    setFailure(null);
    try {
      setFailure(await decide(authorizationId, decision));
    } finally {
      setIsDeciding(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>
          <h1 className="text-2xl font-semibold tracking-tight">{t.heading(clientName)}</h1>
        </CardTitle>
        <CardDescription>{t.access}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm">
          {t.returnsTo} <code className="break-all">{redirectUri}</code>
        </p>
        {isDeciding && <p role="status">{t.deciding}</p>}
        {failure !== null && <FailureAlert>{t.failure[failure]}</FailureAlert>}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={isDeciding}
            onClick={() => void submitDecision(ConsentDecision.Allow)}
          >
            {t.allow}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isDeciding}
            onClick={() => void submitDecision(ConsentDecision.Deny)}
          >
            {t.deny}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
