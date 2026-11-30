"use client";

import { isAuthUnavailable } from "@/app/auth/_utils/auth-unavailable-error";
import { ErrorScreen } from "@/ui/errors/ErrorScreen";

type RootErrorProps = {
  error: Error & { digest?: string };
  retry: () => void;
};

// Catches what the (protected) layout throws, which a boundary inside that
// group could not: a layout's errors go to the boundary of the segment above.
export default function RootError({ error, retry }: RootErrorProps) {
  function handleRetry() {
    retry();
  }

  return <ErrorScreen isAuthUnavailable={isAuthUnavailable(error)} onRetry={handleRetry} />;
}
