import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/ui/kit/alert";

export type FailureAlertProps = {
  children: ReactNode;
};

export function FailureAlert({ children }: FailureAlertProps) {
  return (
    <Alert variant="destructive">
      <AlertDescription>
        {/* The variant's red-at-90% description fails AA contrast; keep the body readable. */}
        <p className="text-foreground">{children}</p>
      </AlertDescription>
    </Alert>
  );
}
