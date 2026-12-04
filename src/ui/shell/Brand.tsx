import { messages } from "@/ui/messages";
import { Logo } from "./Logo";

/** The alligator and the wordmark, in the logo colour. The caller supplies the element around them. */
export function Brand() {
  return (
    <span className="flex items-center gap-1.25 text-primary">
      <Logo className="size-7 medium:size-7.5" />
      <span className="font-wordmark text-[19px] font-bold italic medium:text-[21px]">
        {messages.app.name}
      </span>
    </span>
  );
}
