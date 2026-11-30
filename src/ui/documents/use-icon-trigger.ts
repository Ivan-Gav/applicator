import { cn } from "@/lib/utils";
import { AWAITING_HYDRATION_CLASS, useIsHydrated } from "@/ui/hooks/use-is-hydrated";
import { ICON_BUTTON_CLASS } from "@/ui/icon-button";

export type IconTriggerProps = {
  disabled: boolean;
  className: string;
};

/** An icon trigger's props: disabled until hydration, which its handler needs, yet keeping its look. */
export function useIconTrigger(className = ICON_BUTTON_CLASS): IconTriggerProps {
  const isHydrated = useIsHydrated();
  return {
    disabled: !isHydrated,
    className: cn(className, !isHydrated && AWAITING_HYDRATION_CLASS),
  };
}
