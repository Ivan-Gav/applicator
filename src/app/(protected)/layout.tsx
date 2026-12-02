import type { ReactNode } from "react";
import { leaveDemo, signOut } from "@/app/auth/actions";
import { requireUser } from "@/app/auth/_utils/require-user";
import { placeDataSource, routes, SOURCE_REPOSITORY_URL } from "@/app/routes";
import { canWrite } from "@/domain/user/rules";
import { messages } from "@/ui/messages";
import { OverlayProvider } from "@/ui/overlay/OverlayProvider";
import { DemoBand } from "@/ui/read-only/DemoBand";
import { ReadOnlyProvider } from "@/ui/read-only/ReadOnlyProvider";
import { AppFooter } from "@/ui/shell/AppFooter";
import { AppHeader } from "@/ui/shell/AppHeader";
import { TimeZoneSave } from "@/ui/time-zone/TimeZoneSave";
import { saveTimeZone } from "./actions";

const navLinks = [
  { href: routes.applications, label: messages.nav.applications },
  { href: routes.documents, label: messages.nav.documents },
  { href: routes.dashboard, label: messages.nav.dashboard },
];

type ProtectedLayoutProps = {
  children: ReactNode;
};

// Protects every page in this group. Route handlers and server actions are not
// covered and call requireUser() themselves.
export default async function ProtectedLayout({ children }: ProtectedLayoutProps) {
  const user = await requireUser();
  const isReadOnly = !canWrite(user);

  return (
    <OverlayProvider>
      <ReadOnlyProvider isReadOnly={isReadOnly} repositoryHref={SOURCE_REPOSITORY_URL}>
        {!isReadOnly && <TimeZoneSave savedTimeZone={user.timeZone} save={saveTimeZone} />}
        <AppHeader
          homeHref={routes.applications}
          navLinks={navLinks}
          account={isReadOnly ? undefined : { email: user.email, signOut }}
          band={isReadOnly && <DemoBand leave={leaveDemo} />}
        />
        <main className="flex flex-1 flex-col pt-5 pb-18 medium:pt-7">{children}</main>
        <AppFooter sourceHref={SOURCE_REPOSITORY_URL} placeData={placeDataSource} />
      </ReadOnlyProvider>
    </OverlayProvider>
  );
}
