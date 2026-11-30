import { cn } from "@/lib/utils";
import { BIG_NUMBER_CLASS, HINT_CLASS } from "./DashboardCard";

export type FigureProps = {
  value: number;
  word: string;
  isMuted?: boolean;
};

/** A big number with its word under it. */
export function Figure({ value, word, isMuted = false }: FigureProps) {
  return (
    <div className="flex flex-col gap-1">
      <span className={cn(BIG_NUMBER_CLASS, isMuted && "text-muted-foreground")}>{value}</span>
      <span className={HINT_CLASS}>{word}</span>
    </div>
  );
}
