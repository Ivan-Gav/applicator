"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { MagicLinkRequestStatus, type MagicLinkRequestOutcome } from "@/domain/user/model";
import { type SignInInput, signInSchema } from "@/domain/user/schema";
import { FailureAlert } from "@/ui/FailureAlert";
import { Alert, AlertDescription, AlertTitle } from "@/ui/kit/alert";
import { Button } from "@/ui/kit/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/ui/kit/card";
import { Field, FieldError, FieldLabel } from "@/ui/kit/field";
import { Input } from "@/ui/kit/input";
import { messages } from "@/ui/messages";
import { getMagicLinkOutcomeMessage } from "./sign-in-messages";

const t = messages.signIn;

export type SignInFormProps = {
  /** Where to go once signed in; handed back to `requestMagicLink`. */
  redirectTo: string | null;
  requestMagicLink: (
    redirectTo: string | null,
    input: SignInInput,
  ) => Promise<MagicLinkRequestOutcome>;
  // Why the previous attempt failed, already turned into a sentence; null on a
  // plain visit.
  failureMessage: string | null;
  repositoryHref: string;
};

type View = { kind: "form" } | { kind: "sent"; email: string; wasResent: boolean };

export function SignInForm({
  redirectTo,
  requestMagicLink,
  failureMessage,
  repositoryHref,
}: SignInFormProps) {
  const [view, setView] = useState<View>({ kind: "form" });
  const [notice, setNotice] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "" },
  });
  const hasEmailError = errors.email !== undefined;

  async function sendLink(email: string): Promise<boolean> {
    setNotice(null);
    const outcome = await requestMagicLink(redirectTo, { email });
    if (outcome.status === MagicLinkRequestStatus.Accepted) {
      return true;
    }
    setNotice(getMagicLinkOutcomeMessage(outcome));
    return false;
  }

  const handleFormSubmit = handleSubmit(async ({ email }) => {
    if (await sendLink(email)) {
      setView({ kind: "sent", email, wasResent: false });
    }
  });

  async function handleResend(email: string) {
    setIsResending(true);
    try {
      if (await sendLink(email)) {
        setView({ kind: "sent", email, wasResent: true });
      }
    } finally {
      setIsResending(false);
    }
  }

  function handleUseDifferentAddress(email: string) {
    setNotice(null);
    reset({ email });
    setView({ kind: "form" });
  }

  if (view.kind === "sent") {
    const { email, wasResent } = view;
    return (
      <MagicLinkSentCard
        email={email}
        wasResent={wasResent}
        isResending={isResending}
        notice={notice}
        repositoryHref={repositoryHref}
        onResend={() => void handleResend(email)}
        onUseDifferentAddress={() => handleUseDifferentAddress(email)}
      />
    );
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>
          <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
        </CardTitle>
        <CardDescription>{t.description}</CardDescription>
      </CardHeader>
      <CardContent>
        {failureMessage !== null && (
          <Alert variant="destructive" className="mb-4" aria-labelledby="sign-in-failure-title">
            <AlertTitle id="sign-in-failure-title">{t.failureTitle}</AlertTitle>
            <AlertDescription>
              {/* The variant's red-at-90% description fails AA contrast; keep the body readable. */}
              <p className="text-foreground">{failureMessage}</p>
            </AlertDescription>
          </Alert>
        )}
        <form
          onSubmit={(event) => void handleFormSubmit(event)}
          noValidate
          className="flex flex-col gap-4"
        >
          <Field data-invalid={hasEmailError ? true : undefined}>
            <FieldLabel htmlFor="email">{t.emailLabel}</FieldLabel>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              aria-invalid={hasEmailError ? true : undefined}
              aria-describedby={hasEmailError ? "email-error" : undefined}
              {...register("email")}
            />
            <FieldError
              id="email-error"
              errors={hasEmailError ? [{ message: t.invalidEmail }] : []}
            />
          </Field>
          {notice !== null && <FailureAlert>{notice}</FailureAlert>}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? t.sending : t.submit}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

type MagicLinkSentCardProps = {
  email: string;
  wasResent: boolean;
  isResending: boolean;
  notice: string | null;
  repositoryHref: string;
  onResend: () => void;
  onUseDifferentAddress: () => void;
};

function MagicLinkSentCard({
  email,
  wasResent,
  isResending,
  notice,
  repositoryHref,
  onResend,
  onUseDifferentAddress,
}: MagicLinkSentCardProps) {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>
          <h1 className="text-2xl font-semibold tracking-tight">{t.inbox.title}</h1>
        </CardTitle>
        <CardDescription>
          {t.inbox.sentToBefore} <strong className="text-foreground">{email}</strong>
          {t.inbox.sentToAfter} {t.inbox.hint}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          {t.inbox.noAccounts}{" "}
          <a href={repositoryHref} className="text-foreground underline underline-offset-4">
            {t.inbox.viewOnGithub}
          </a>
        </p>
        {wasResent && <p role="status">{t.inbox.resent}</p>}
        {notice !== null && <FailureAlert>{notice}</FailureAlert>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={isResending} onClick={onResend}>
            {isResending ? t.sending : t.inbox.sendAgain}
          </Button>
          <Button type="button" variant="outline" onClick={onUseDifferentAddress}>
            {t.inbox.useDifferentAddress}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
