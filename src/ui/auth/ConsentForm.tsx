"use client";

import { useState } from "react";
import { ConsentDecision, type ConsentFailure } from "@/domain/user/model";
import { Alert, AlertDescription } from "@/ui/kit/alert";
import { Button } from "@/ui/kit/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/ui/kit/card";
import { messages } from "@/ui/messages";

const t = messages.oauthConsent;

export type ConsentFormProps = {
  clientName: string;
  /** Where the browser goes once the user has decided, shown so they know. */
  redirectUri: string;
  /** Records the decision and leaves the page; resolves only with why it could not. */
  decide: (decision: ConsentDecision) => Promise<ConsentFailure>;
};

export function ConsentForm({ clientName, redirectUri, decide }: ConsentFormProps) {
  const [deciding, setDeciding] = useState(false);
  const [failure, setFailure] = useState<ConsentFailure | null>(null);

  async function choose(decision: ConsentDecision) {
    setDeciding(true);
    setFailure(null);
    try {
      setFailure(await decide(decision));
    } finally {
      setDeciding(false);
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
        {deciding && <p role="status">{t.deciding}</p>}
        {failure && (
          <Alert variant="destructive">
            <AlertDescription>
              <p className="text-foreground">{t.failure[failure]}</p>
            </AlertDescription>
          </Alert>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={deciding}
            onClick={() => void choose(ConsentDecision.Allow)}
          >
            {t.allow}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={deciding}
            onClick={() => void choose(ConsentDecision.Deny)}
          >
            {t.deny}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export type ConsentNoticeProps = { title: string; description: string };

/** Why there is nothing to decide on this page. */
export function ConsentNotice({ title, description }: ConsentNoticeProps) {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
    </Card>
  );
}
