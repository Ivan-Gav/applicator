import { Button } from "@/ui/kit/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/ui/kit/card";
import { messages } from "@/ui/messages";

export type ErrorScreenProps = {
  // Supabase Auth is unreachable; the session itself may be fine.
  isAuthUnavailable: boolean;
  onRetry: () => void;
};

const t = messages.error;

export function ErrorScreen({ isAuthUnavailable, onRetry }: ErrorScreenProps) {
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>
            <h1 className="text-2xl font-semibold tracking-tight">
              {isAuthUnavailable ? t.authUnavailableTitle : t.title}
            </h1>
          </CardTitle>
          <CardDescription>
            {isAuthUnavailable ? t.authUnavailableDescription : t.description}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button" onClick={onRetry}>
            {t.retry}
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
