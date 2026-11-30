import type { ReactNode } from "react";
import { leaveDemo, signOut } from "@/app/auth/actions";
import { requireUser } from "@/app/auth/_utils/require-user";
import { placeDataSource, routes, sourceRepositoryUrl } from "@/app/routes";
import { canWrite } from "@/domain/user/rules";
import { messages } from "@/ui/messages";
import { DemoBand } from "@/ui/read-only/DemoBand";
import { ReadOnlyProvider } from "@/ui/read-only/ReadOnlyProvider";
import { AppFooter } from "@/ui/shell/AppFooter";
import { AppHeader } from "@/ui/shell/AppHeader";
import { TimeZoneSave } from "@/ui/time-zone/TimeZoneSave";
import { saveTimeZone } from "./actions";

const navItems = [
  { href: routes.applications, label: messages.nav.applications },
  { href: routes.documents, label: messages.nav.documents },
  { href: routes.dashboard, label: messages.nav.dashboard },
];

// Protects every page in this group. Route handlers and server actions are not
// covered and call requireUser() themselves.
export default async function ProtectedLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const readOnly = !canWrite(user);

  return (
    <ReadOnlyProvider readOnly={readOnly} repositoryHref={sourceRepositoryUrl}>
      {!readOnly && <TimeZoneSave saved={user.timeZone} save={saveTimeZone} />}
      <AppHeader
        homeHref={routes.applications}
        navItems={navItems}
        account={readOnly ? null : { email: user.email, signOut }}
        band={readOnly && <DemoBand leave={leaveDemo} />}
      />
      <main className="flex flex-1 flex-col pt-7 pb-18">{children}</main>
      <AppFooter sourceHref={sourceRepositoryUrl} placeData={placeDataSource} />
    </ReadOnlyProvider>
  );
}
