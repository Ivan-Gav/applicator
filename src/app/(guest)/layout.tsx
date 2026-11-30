import type { ReactNode } from "react";
import { requireAnonymous } from "@/app/auth/_utils/require-anonymous";

type GuestLayoutProps = {
  children: ReactNode;
};

// The magic link callback stays outside: it must also run with a session.
export default async function GuestLayout({ children }: GuestLayoutProps) {
  await requireAnonymous();

  return children;
}
