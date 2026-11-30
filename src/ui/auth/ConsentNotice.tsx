import { Card, CardDescription, CardHeader, CardTitle } from "@/ui/kit/card";

export type ConsentNoticeProps = {
  title: string;
  description: string;
};

/** Why there is nothing to decide on the consent page. */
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
