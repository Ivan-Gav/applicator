import { cn } from "@/lib/utils";
import { messages } from "@/ui/messages";
import { Logo } from "./Logo";

export const BrandSize = {
  // In the header.
  Header: "header",
  // On the home page, half as large again.
  Hero: "hero",
} as const;
export type BrandSize = (typeof BrandSize)[keyof typeof BrandSize];

export type BrandProps = {
  size: BrandSize;
};

/** The alligator and the wordmark, in the logo colour. The caller supplies the element around them. */
export function Brand({ size }: BrandProps) {
  const isHero = size === BrandSize.Hero;

  return (
    <span className={cn("flex items-center text-primary", isHero ? "gap-2" : "gap-1.25")}>
      <Logo className={isHero ? "size-11.25" : "size-7 medium:size-7.5"} />
      <span
        className={cn(
          "font-wordmark font-bold italic",
          isHero ? "text-[32px]" : "text-[19px] medium:text-[21px]",
        )}
      >
        {messages.app.name}
      </span>
    </span>
  );
}
